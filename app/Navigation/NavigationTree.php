<?php

declare(strict_types=1);

namespace Plasma\Navigation;

use Illuminate\Database\Eloquent\Builder;
use Plasma\Models\Link;

/** Reads the navigation as the nested payload the frontend consumes. */
final class NavigationTree
{
    /** @return list<array<string, mixed>> every entry, enabled or not (admin editor) */
    public function all(): array
    {
        return $this->build(false);
    }

    /** @return list<array<string, mixed>> enabled entries only; children of a disabled dropdown are dropped with it */
    public function visible(): array
    {
        return $this->build(true);
    }

    /** @return array<string, mixed> */
    public function present(Link $link): array
    {
        return [
            'id' => $link->id,
            'type' => $link->type,
            'scope' => $link->scope,
            'label' => $link->label,
            'url' => $link->url,
            'icon' => $link->icon,
            'new_tab' => $link->new_tab,
            'enabled' => $link->enabled,
            'permission' => $link->permission,
            'order' => $link->order,
            'badge_text' => $link->badge_text,
            'badge_background' => $link->badge_background,
            'badge_color' => $link->badge_color,
            'badge_icon' => $link->badge_icon,
            'children' => $link->relationLoaded('children')
                ? $link->children->map(fn (Link $child): array => [...$this->present($child), 'children' => []])->values()->all()
                : [],
        ];
    }

    /** @return list<array<string, mixed>> */
    private function build(bool $enabledOnly): array
    {
        $links = Link::query()->whereNull('parent_id')->orderBy('order')->orderBy('id')
            ->when($enabledOnly, fn (Builder $query): Builder => $query->where('enabled', true))
            ->with('children')
            ->get();

        if ($enabledOnly) {
            foreach ($links as $link) {
                $link->setRelation('children', $link->children->filter(fn (Link $child): bool => $child->enabled)->values());
            }
        }

        return array_values($links->map($this->present(...))->all());
    }
}

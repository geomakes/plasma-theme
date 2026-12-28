<?php

declare(strict_types=1);

namespace Plasma\Navigation;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Plasma\Models\Link;

/** Creates and reorders navigation entries, keeping the tree two levels deep. */
final class LinkWriter
{
    /**
     * A child always lives in a dropdown, takes its scope and is a plain link. A badge is
     * unique per (scope, page): saving one for a page that has a badge updates it.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function create(array $attributes, ?int $parentId): Link
    {
        if ($parentId !== null) {
            $parent = Link::query()->whereNull('parent_id')->find($parentId);
            if (! $parent instanceof Link || $parent->type !== Link::TYPE_DROPDOWN) {
                throw ValidationException::withMessages(['parent_id' => 'Links can only be added to a top-level dropdown.']);
            }

            $attributes['scope'] = $parent->scope;
            $attributes['type'] = Link::TYPE_LINK;
        }

        if (($attributes['type'] ?? null) === Link::TYPE_BADGE) {
            $existing = Link::query()
                ->where('type', Link::TYPE_BADGE)
                ->where('scope', $attributes['scope'] ?? 'always')
                ->where('url', $attributes['url'] ?? '')
                ->first();
            if ($existing instanceof Link) {
                $existing->update($attributes);

                return $existing;
            }
        }

        return DB::transaction(function () use ($attributes, $parentId): Link {
            // Top-level entries are ordered per scope, children per dropdown.
            $maxOrder = $parentId === null
                ? Link::query()->whereNull('parent_id')->where('scope', $attributes['scope'] ?? 'always')->lockForUpdate()->max('order')
                : Link::query()->where('parent_id', $parentId)->lockForUpdate()->max('order');
            $link = new Link($attributes);
            $link->parent_id = $parentId;
            $link->order = is_numeric($maxOrder) ? (int) $maxOrder + 1 : 0;
            $link->save();

            return $link;
        });
    }

    /** @param list<int> $ids the new order of siblings under $parentId (null: top level) */
    public function reorder(array $ids, ?int $parentId): void
    {
        DB::transaction(function () use ($ids, $parentId): void {
            foreach ($ids as $index => $id) {
                Link::query()->whereKey($id)->where('parent_id', $parentId)->update(['order' => $index]);
            }
        });
    }
}

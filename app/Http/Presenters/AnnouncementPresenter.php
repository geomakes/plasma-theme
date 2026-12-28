<?php

declare(strict_types=1);

namespace Plasma\Http\Presenters;

use Plasma\Models\Announcement;

final class AnnouncementPresenter
{
    /** @return array<string, mixed> */
    public static function present(Announcement $announcement): array
    {
        return [
            'id' => $announcement->id,
            'enabled' => $announcement->enabled,
            'variation' => $announcement->variation,
            'placement' => $announcement->placement,
            'type' => $announcement->type,
            'icon' => $announcement->icon,
            'title' => $announcement->title,
            'text' => $announcement->text,
            'button_label' => $announcement->button_label,
            'button_link' => $announcement->button_link,
            'egg_ids' => $announcement->egg_ids,
            'node_ids' => $announcement->node_ids,
            'is_permanent' => $announcement->is_permanent,
            'expires_at' => $announcement->expires_at?->toIso8601String(),
            'order' => $announcement->order,
            'created_at' => $announcement->created_at?->toIso8601String(),
            'updated_at' => $announcement->updated_at?->toIso8601String(),
        ];
    }
}

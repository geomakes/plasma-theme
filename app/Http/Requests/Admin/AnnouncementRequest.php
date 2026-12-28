<?php

declare(strict_types=1);

namespace Plasma\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Override;
use Plasma\Validation\NavigableUrl;

/**
 * Create (POST: the presentation fields are required) or partial update (PUT) of an
 * announcement. Text is plain text: it is never rendered as HTML.
 */
final class AnnouncementRequest extends FormRequest
{
    public const int MAX_TEXT_LENGTH = 5000;

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $required = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'enabled' => ['sometimes', 'boolean'],
            'variation' => [$required, 'string', Rule::in(['split', 'solid', 'outline'])],
            'placement' => [$required, 'string', Rule::in(['above-content', 'topbar'])],
            'type' => [$required, 'string', Rule::in(['info', 'success', 'warning', 'error'])],
            'icon' => [$required, 'string', 'max:64', 'regex:/^[a-z0-9-]+$/'],
            'title' => ['sometimes', 'nullable', 'string', 'max:255'],
            'text' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_TEXT_LENGTH],
            'button_label' => ['sometimes', 'nullable', 'string', 'max:255'],
            'button_link' => ['sometimes', 'nullable', 'string', 'max:500', new NavigableUrl],
            'egg_ids' => ['sometimes', 'nullable', 'array', 'max:500'],
            'egg_ids.*' => ['integer', 'distinct', 'exists:eggs,id'],
            'node_ids' => ['sometimes', 'nullable', 'array', 'max:500'],
            'node_ids.*' => ['integer', 'distinct', 'exists:nodes,id'],
            'is_permanent' => ['sometimes', 'boolean'],
            'expires_at' => ['sometimes', 'nullable', 'date'],
            'order' => ['sometimes', 'nullable', 'integer', 'between:-100000,100000'],
        ];
    }

    /**
     * The validated attributes ready to persist: empty target lists mean "everywhere",
     * permanent announcements carry no expiry, and control characters are removed.
     *
     * @return array<string, mixed>
     */
    public function toAttributes(): array
    {
        /** @var array<string, mixed> $data */
        $data = $this->validated();

        foreach (['egg_ids', 'node_ids'] as $key) {
            if (array_key_exists($key, $data)) {
                $data[$key] = is_array($data[$key]) && $data[$key] !== [] ? array_values(array_map(fn (mixed $id): int => is_numeric($id) ? (int) $id : 0, $data[$key])) : null;
            }
        }

        if (($data['is_permanent'] ?? null) === true) {
            $data['expires_at'] = null;
        }

        if (array_key_exists('order', $data)) {
            $data['order'] = is_numeric($data['order']) ? (int) $data['order'] : 0;
        }

        foreach (['title', 'text', 'button_label'] as $key) {
            if (isset($data[$key]) && is_string($data[$key])) {
                $data[$key] = preg_replace('/[^\P{Cc}\n\t]/u', '', $data[$key]);
            }
        }

        return $data;
    }

    #[Override]
    protected function prepareForValidation(): void
    {
        foreach (['egg_ids', 'node_ids'] as $key) {
            if ($this->input($key) === []) {
                $this->merge([$key => null]);
            }
        }
    }
}

<?php

declare(strict_types=1);

namespace Plasma\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Override;
use Plasma\Models\Link;
use Plasma\Security\UrlPolicy;

/**
 * Create (POST) or partial update (PUT) of a navigation entry. The URL rule depends on the
 * entry type: links need a same-site path or http(s) URL, badges a page key such as
 * `server:files`, dropdowns no URL at all.
 */
final class LinkRequest extends FormRequest
{
    private const string HEX_COLOUR = '/^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/';

    private const string BADGE_PAGE = '/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/';

    private const string DEFAULT_BADGE_BACKGROUND = '#6bdacc';

    private const string DEFAULT_BADGE_COLOR = '#00201c';

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $creating = $this->isMethod('POST');

        return [
            'type' => [$creating ? 'required' : 'sometimes', 'string', Rule::in(Link::TYPES)],
            'scope' => ['sometimes', 'string', Rule::in(Link::SCOPES)],
            'parent_id' => ['sometimes', 'nullable', 'integer'],
            'label' => [$creating ? 'required' : 'sometimes', 'string', 'max:100'],
            'url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'icon' => ['sometimes', 'nullable', 'string', 'max:50', 'regex:/^[a-z0-9-]+$/'],
            'new_tab' => ['sometimes', 'boolean'],
            'enabled' => ['sometimes', 'boolean'],
            'permission' => ['sometimes', 'nullable', 'string', 'max:80', 'regex:/^[a-z0-9.*_-]*$/'],
            'badge_text' => ['sometimes', 'nullable', 'string', 'max:24'],
            'badge_background' => ['sometimes', 'nullable', 'string', 'regex:'.self::HEX_COLOUR],
            'badge_color' => ['sometimes', 'nullable', 'string', 'regex:'.self::HEX_COLOUR],
            'badge_icon' => ['sometimes', 'nullable', 'string', 'max:50', 'regex:/^[a-z0-9-]+$/'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $type = $this->effectiveType();
            $url = $this->input('url', $this->existingLink()?->url);
            $url = is_string($url) ? $url : '';

            if ($type === Link::TYPE_BADGE && preg_match(self::BADGE_PAGE, $url) !== 1) {
                $validator->errors()->add('url', 'Choose the page the badge belongs to.');
            }

            if ($type === Link::TYPE_LINK && ! UrlPolicy::isNavigable($url)) {
                $validator->errors()->add('url', 'The url must be a path starting with "/" or an http(s) URL.');
            }

            if ($type === Link::TYPE_BADGE && $this->isMethod('POST') && ! $this->has('scope')) {
                $validator->errors()->add('scope', 'A badge needs the scope of its page.');
            }
        }];
    }

    /**
     * Validated attributes ready to persist (parent_id excluded; the controller decides it).
     *
     * @return array<string, mixed>
     */
    public function toAttributes(): array
    {
        /** @var array<string, mixed> $data */
        $data = $this->safe()->except('parent_id');

        if ($this->effectiveType() === Link::TYPE_DROPDOWN) {
            $data['url'] = '';
        } elseif ($this->isMethod('POST') || array_key_exists('url', $data)) {
            $data['url'] = is_string($data['url'] ?? null) ? $data['url'] : '';
        }

        foreach (['badge_background', 'badge_color'] as $key) {
            if (isset($data[$key]) && is_string($data[$key])) {
                $data[$key] = $this->expandHex($data[$key]);
            }
        }

        if (isset($data['badge_text']) && $data['badge_text'] !== '') {
            $existing = $this->existingLink();
            $data['badge_background'] ??= $existing->badge_background ?? self::DEFAULT_BADGE_BACKGROUND;
            $data['badge_color'] ??= $existing->badge_color ?? self::DEFAULT_BADGE_COLOR;
        }

        return $data;
    }

    public function parentId(): ?int
    {
        $parent = $this->validated('parent_id');

        return is_numeric($parent) ? (int) $parent : null;
    }

    public function effectiveType(): string
    {
        $type = $this->input('type', $this->existingLink()?->type);

        return is_string($type) ? $type : Link::TYPE_LINK;
    }

    #[Override]
    protected function prepareForValidation(): void
    {
        $trimmed = [];
        foreach (['label', 'url', 'icon', 'permission', 'badge_text', 'badge_background', 'badge_color', 'badge_icon'] as $key) {
            if ($this->exists($key) && is_string($this->input($key))) {
                $value = mb_trim($this->string($key)->toString());
                $trimmed[$key] = $value === '' && $key !== 'url' && $key !== 'label' ? null : $value;
            }
        }

        $this->merge($trimmed);
    }

    private function expandHex(string $value): string
    {
        $value = mb_strtolower($value);

        return mb_strlen($value) === 4 ? '#'.$value[1].$value[1].$value[2].$value[2].$value[3].$value[3] : $value;
    }

    private function existingLink(): ?Link
    {
        $link = $this->route('link');

        return $link instanceof Link ? $link : null;
    }
}

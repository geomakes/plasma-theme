import { EditorCard, Segmented, SliderSetting, TextAreaSetting, TextSetting, ToggleSetting } from '../kit';
import { PLAYER_COUNT_OPTIONS, fieldElementId, type SecretKey } from '../../editorModel';
import type { SectionProps } from '../types';
import OAuthPanel from './oauth/OAuthPanel';

/*
 * Integrations, OAuth & SEO — the Stitch screen: OAuth & Auth (providers, registration, captcha),
 * Billing & Bot (billing platform and URL, keys, RAM upgrade, player count) and SEO & Meta.
 */

type IntegrationsTab = 'oauth' | 'billing' | 'seo';

function SecretField({
    fieldKey,
    label,
    help,
    value,
    configured,
    onChange,
}: {
    readonly fieldKey: SecretKey;
    readonly label: string;
    readonly help: string;
    readonly value: string;
    readonly configured: boolean;
    readonly onChange: (value: string) => void;
}) {
    const id = fieldElementId(fieldKey);

    return (
        <div id={id} className='flex flex-col gap-xs'>
            <label
                htmlFor={`${id}-control`}
                className='flex items-center gap-sm font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'
            >
                {label}
                {configured && (
                    <span className='rounded-full bg-light-success/15 px-sm py-0.5 font-label text-label-sm text-light-success dark:bg-dark-success/15 dark:text-dark-success'>
                        Set
                    </span>
                )}
            </label>
            <input
                id={`${id}-control`}
                type='password'
                className='h-9 w-full rounded-sm border border-light-outline bg-light-surface px-sm font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                value={value}
                placeholder={configured ? '•••••••• (stored, type to replace)' : 'Not set'}
                autoComplete='new-password'
                onChange={(event) => onChange(event.currentTarget.value)}
            />
            <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                {help}
            </p>
        </div>
    );
}

export default function IntegrationsSection({
    provider,
    theme,
    secrets,
    secretConfigured,
    onProvider,
    onSecret,
    onTheme,
    tab: tabValue,
}: SectionProps) {
    const tab = tabValue as IntegrationsTab;

    return (
        <div className='flex flex-col gap-lg p-lg'>
            {tab === 'oauth' && (
                <OAuthPanel
                    provider={provider}
                    secrets={secrets}
                    secretConfigured={secretConfigured}
                    onProvider={onProvider}
                    onSecret={onSecret}
                />
            )}

            {tab === 'billing' && (
                <>
                    <EditorCard
                        title='Billing Integration'
                        hint='The billing platform and the portal URL used by the Billing quick action.'
                    >
                        <ToggleSetting
                            fieldKey='billing_enabled'
                            label='Enable billing'
                            help='Show the Billing card and quick action. Needs the Billing URL below.'
                            checked={provider.billing_enabled === true}
                            onChange={(value) => onProvider('billing_enabled', value)}
                        />
                        <div id={fieldElementId('billing_platform')}>
                            <Segmented
                                label='Billing platform'
                                value={String(provider.billing_platform ?? 'whmcs')}
                                onChange={(value) => onProvider('billing_platform', value)}
                                options={[
                                    { value: 'whmcs', label: 'WHMCS' },
                                    { value: 'paymenter', label: 'Paymenter' },
                                ]}
                            />
                        </div>
                        <TextSetting
                            fieldKey='billing_url'
                            label='Billing URL'
                            type='url'
                            value={String(provider.billing_url ?? '')}
                            placeholder='https://billing.example.com'
                            onChange={(value) => onProvider('billing_url', value)}
                        />
                        {provider.billing_enabled === true && String(provider.billing_url ?? '').trim() === '' && (
                            <p
                                role='status'
                                data-plasma-billing-url-hint=''
                                className='rounded-sm border border-light-warning/40 bg-light-warning/10 px-sm py-xs font-body text-body-sm text-light-warning dark:border-dark-warning/40 dark:bg-dark-warning/10 dark:text-dark-warning'
                            >
                                The Billing URL is empty: the Billing card and the dashboard Billing quick action only
                                appear when it is set.
                            </p>
                        )}
                    </EditorCard>

                    <EditorCard title='Billing API' hint='Secrets are encrypted and never sent back to the browser.'>
                        <SecretField
                            fieldKey='billing_api_key'
                            label='API key'
                            help='Billing API key.'
                            value={secrets.billing_api_key}
                            configured={secretConfigured.billing_api_key}
                            onChange={(value) => onSecret('billing_api_key', value)}
                        />
                        <SecretField
                            fieldKey='billing_api_identifier'
                            label='API identifier'
                            help='Billing API identifier.'
                            value={secrets.billing_api_identifier}
                            configured={secretConfigured.billing_api_identifier}
                            onChange={(value) => onSecret('billing_api_identifier', value)}
                        />
                        <SecretField
                            fieldKey='billing_api_secret'
                            label='API secret'
                            help='Billing API secret.'
                            value={secrets.billing_api_secret}
                            configured={secretConfigured.billing_api_secret}
                            onChange={(value) => onSecret('billing_api_secret', value)}
                        />
                    </EditorCard>

                    <EditorCard title='RAM upgrade alert'>
                        <ToggleSetting
                            fieldKey='ram_upgrade_enabled'
                            label='Enable RAM upgrade alert'
                            checked={provider.ram_upgrade_enabled === true}
                            onChange={(value) => onProvider('ram_upgrade_enabled', value)}
                        />
                        <SliderSetting
                            fieldKey='ram_upgrade_threshold'
                            label='Threshold'
                            value={Number(provider.ram_upgrade_threshold ?? 85)}
                            min={50}
                            max={100}
                            unit='%'
                            onChange={(value) => onProvider('ram_upgrade_threshold', String(value))}
                        />
                        <TextSetting
                            fieldKey='ram_upgrade_title'
                            label='Alert title'
                            value={String(provider.ram_upgrade_title ?? '')}
                            onChange={(value) => onProvider('ram_upgrade_title', value)}
                        />
                        <TextAreaSetting
                            fieldKey='ram_upgrade_text'
                            label='Alert text'
                            value={String(provider.ram_upgrade_text ?? '')}
                            rows={2}
                            onChange={(value) => onProvider('ram_upgrade_text', value)}
                        />
                        <TextSetting
                            fieldKey='ram_upgrade_link'
                            label='Fallback link'
                            type='url'
                            value={String(provider.ram_upgrade_link ?? '')}
                            onChange={(value) => onProvider('ram_upgrade_link', value)}
                        />
                    </EditorCard>

                    <EditorCard title='Player count'>
                        <ToggleSetting
                            fieldKey='player_count_enabled'
                            label='Show player count'
                            checked={provider.player_count_enabled === true}
                            onChange={(value) => onProvider('player_count_enabled', value)}
                        />
                        <div id={fieldElementId('player_count_placement')}>
                            <Segmented
                                label='Player count placement'
                                value={String(provider.player_count_placement ?? 'sidebar')}
                                onChange={(value) => onProvider('player_count_placement', value)}
                                options={PLAYER_COUNT_OPTIONS}
                            />
                        </div>
                    </EditorCard>
                </>
            )}

            {tab === 'seo' && (
                <EditorCard title='Search Engine Indexing' hint='Metadata used by search engines and link previews.'>
                    <ToggleSetting
                        fieldKey='seo_indexing'
                        label='Allow crawlers to index public pages'
                        checked={theme.seo_indexing !== false}
                        onChange={(value) => onTheme({ seo_indexing: value })}
                    />
                    <TextSetting
                        fieldKey='seo_meta_title'
                        label='Meta Title'
                        value={String(theme.seo_meta_title ?? '')}
                        maxLength={120}
                        placeholder='Plasma — Game Server Panel'
                        onChange={(value) => onTheme({ seo_meta_title: value })}
                    />
                    <TextAreaSetting
                        fieldKey='seo_meta_description'
                        label='Meta Description'
                        value={String(theme.seo_meta_description ?? '')}
                        rows={3}
                        placeholder='Deploy and manage Minecraft, Valheim, Rust and dedicated game servers.'
                        onChange={(value) => onTheme({ seo_meta_description: value })}
                    />
                </EditorCard>
            )}
        </div>
    );
}

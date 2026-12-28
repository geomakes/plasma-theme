import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Egg, ImagePlus, LoaderCircle, Search, Trash2, Upload } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import { toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import { ConfirmDialog } from '../../../../ui/ConfirmDialog';
import { EGG_IMAGE_ACCEPT, EGG_IMAGE_MAX_KILOBYTES } from '../../../editorModel';
import { fetchEggImages, removeEggImage, uploadEggImage, type EggImageData } from '../../../editorApi';
import { PanelEmpty, PanelError, cx } from '../../kit';
import { publishSavedChange } from '../../../../core/liveSettings';

/*
 * Egg Images — the Stitch panel of Branding & Appearance: one card background per egg, uploaded
 * immediately against the extension's egg-images routes (multipart `file`, per-egg id). The
 * backend accepts PNG, JPEG, GIF, WebP and AVIF up to 2048 KB (no SVG); the picker checks the
 * same type and size up front so the common mistake is reported before the request. Removing
 * falls back to the generated server card look. The search box filters by name or tag; the
 * shell's `search` prop still filters too (in v2 the global box replaces the panel while typing).
 */

const EGG_QUERY_KEY = ['plasma-editor', 'egg-images'] as const;
const ACCEPTED: readonly string[] = EGG_IMAGE_ACCEPT;
const MAX_BYTES = EGG_IMAGE_MAX_KILOBYTES * 1024;

function eggFileProblem(file: File): string | null {
    if (!ACCEPTED.includes(file.type)) {
        return 'Use a PNG, JPEG, GIF, WebP or AVIF image.';
    }
    if (file.size > MAX_BYTES) {
        return 'That image is larger than 2 MB.';
    }

    return null;
}

export interface EggImagesPanelProps {
    readonly search: string;
}

export default function EggImagesPanel({ search }: EggImagesPanelProps) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: EGG_QUERY_KEY,
        queryFn: ({ signal }) => fetchEggImages(signal),
    });
    const [query, setQuery] = useState('');
    const [busyIds, setBusyIds] = useState<readonly number[]>([]);
    const [uploadError, setUploadError] = useState<{ readonly id: number; readonly message: string } | null>(null);
    const [removing, setRemoving] = useState<EggImageData | null>(null);
    const terms = [search.trim().toLowerCase(), query.trim().toLowerCase()].filter((term) => term !== '');
    const shownTerm = [search.trim(), query.trim()].filter((term) => term !== '').join(' ');
    const all = list.data ?? [];
    const visible =
        terms.length === 0
            ? all
            : all.filter((egg) => {
                  const haystack = `${egg.name} ${egg.tags.join(' ')}`.toLowerCase();

                  return terms.every((term) => haystack.includes(term));
              });
    const refresh = () => {
        publishSavedChange({ content: true });

        return queryClient.invalidateQueries({ queryKey: EGG_QUERY_KEY });
    };

    const remove = useMutation({
        mutationFn: (egg: EggImageData) => removeEggImage(egg.id),
        onSuccess: (_, egg) => {
            toast.success(`Removed the background for ${egg.name}.`);
            setRemoving(null);
            void refresh();
        },
        onError: (cause) => toast.error(describeApiError(cause)),
    });

    const upload = async (egg: EggImageData, file: File) => {
        setBusyIds((ids) => [...ids, egg.id]);
        setUploadError(null);
        try {
            await uploadEggImage(egg.id, file);
            toast.success(`Background for ${egg.name} updated.`);
            await refresh();
        } catch (cause) {
            const message = describeApiError(cause);
            setUploadError({ id: egg.id, message });
            toast.error(message);
        } finally {
            setBusyIds((ids) => ids.filter((id) => id !== egg.id));
        }
    };

    return (
        <div className='flex flex-col gap-md'>
            <div className='flex flex-col gap-xs'>
                <div className='flex items-center justify-between gap-sm'>
                    <span className='font-label text-label-md text-light-on-surface dark:text-dark-on-surface'>
                        Egg Images
                    </span>
                    <span className='shrink-0 font-mono text-mono-sm text-light-success dark:text-dark-success'>
                        Auto-saved
                    </span>
                </div>
                <p className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    Background art for each server type, used on dashboard cards and headers. Uploads and removals are
                    saved immediately.
                </p>
            </div>

            <label className='flex h-9 items-center gap-sm rounded-sm border border-light-outline bg-light-surface px-md transition-colors focus-within:border-light-primary dark:border-dark-outline dark:bg-dark-surface dark:focus-within:border-dark-primary'>
                <Search
                    className='size-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    aria-hidden
                />
                <input
                    type='search'
                    value={query}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                    placeholder='Find an egg by name or tag...'
                    aria-label='Find an egg by name or tag'
                    className='w-full min-w-0 border-0 bg-transparent p-0 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-0 dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant'
                />
            </label>

            {list.isPending ? (
                <div role='status' aria-busy='true' aria-label='Loading eggs' className='grid grid-cols-2 gap-sm'>
                    {[0, 1, 2, 3].map((index) => (
                        <div
                            key={index}
                            className='flex min-w-0 flex-col gap-sm rounded-md border border-light-outline bg-light-surface-container p-sm dark:border-dark-outline dark:bg-dark-surface-container'
                        >
                            <span className='block h-20 w-full animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                            <span className='block h-3.5 w-24 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                            <span className='block h-3 w-16 animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high' />
                        </div>
                    ))}
                </div>
            ) : list.isError ? (
                <PanelError
                    title='Could not load egg images.'
                    message={describeApiError(list.error)}
                    onRetry={() => void list.refetch()}
                    retrying={list.isFetching}
                />
            ) : all.length === 0 ? (
                <PanelEmpty
                    icon={Egg}
                    title='No eggs yet'
                    description='Eggs are the server templates defined in the panel. Once an egg exists, set its card background here.'
                />
            ) : visible.length === 0 ? (
                <p
                    role='status'
                    className='rounded-sm border border-dashed border-light-outline bg-light-surface p-lg text-center font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant'
                >
                    No eggs match “{shownTerm}”. Try a name or a tag.
                </p>
            ) : (
                <ul className='grid grid-cols-2 gap-sm' aria-label='Egg images'>
                    {visible.map((egg) => (
                        <EggCard
                            key={egg.id}
                            egg={egg}
                            busy={busyIds.includes(egg.id)}
                            error={uploadError?.id === egg.id ? uploadError.message : ''}
                            onUpload={(file) => void upload(egg, file)}
                            onRemove={() => setRemoving(egg)}
                        />
                    ))}
                </ul>
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!remove.isPending) setRemoving(null);
                }}
                title={removing === null ? 'Remove egg background?' : `Remove the background for ${removing.name}?`}
                description='Server cards for this egg fall back to their generated look. You can upload another image at any time.'
                confirmLabel='Remove image'
                tone='danger'
                pending={remove.isPending}
                onConfirm={() => {
                    if (removing !== null) remove.mutate(removing);
                }}
            />
        </div>
    );
}

interface EggCardProps {
    readonly egg: EggImageData;
    readonly busy: boolean;
    readonly error: string;
    readonly onUpload: (file: File) => void;
    readonly onRemove: () => void;
}

function EggCard({ egg, busy, error, onUpload, onRemove }: EggCardProps) {
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [fileError, setFileError] = useState('');
    const problem = fileError !== '' ? fileError : error;

    const pick = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file === undefined) return;
        const invalid = eggFileProblem(file);
        if (invalid !== null) {
            setFileError(invalid);
            return;
        }
        setFileError('');
        onUpload(file);
    };

    return (
        <li className='flex min-w-0 flex-col gap-sm rounded-md border border-light-outline bg-light-surface-container p-sm dark:border-dark-outline dark:bg-dark-surface-container'>
            <div
                className={cx(
                    'flex h-20 items-center justify-center overflow-hidden rounded-sm border bg-light-surface dark:bg-dark-surface',
                    egg.image === null
                        ? 'border-dashed border-light-outline dark:border-dark-outline'
                        : 'border-light-outline dark:border-dark-outline'
                )}
            >
                {egg.image === null ? (
                    <span className='flex flex-col items-center gap-xs text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                        <ImagePlus className='size-5' aria-hidden />
                        <span className='font-body text-body-sm'>No background</span>
                    </span>
                ) : (
                    <img
                        src={egg.image}
                        alt={`${egg.name} card background`}
                        className='block h-full w-full object-cover'
                    />
                )}
            </div>
            <div className='flex min-w-0 flex-col'>
                <h3 className='truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {egg.name}
                </h3>
                <p className='truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {egg.tags.length > 0 ? egg.tags.join(', ') : 'No tags'}
                </p>
            </div>
            <div className='flex items-center gap-xs'>
                <input
                    ref={inputRef}
                    id={inputId}
                    type='file'
                    accept={EGG_IMAGE_ACCEPT.join(',')}
                    className='sr-only'
                    tabIndex={-1}
                    aria-label={`${egg.name} background image file`}
                    onChange={pick}
                />
                <button
                    type='button'
                    disabled={busy}
                    onClick={() => inputRef.current?.click()}
                    aria-label={`${egg.image === null ? 'Upload' : 'Replace'} background for ${egg.name}`}
                    className='inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-xs rounded-sm border border-light-outline bg-light-surface px-sm font-label text-label-sm text-light-on-surface transition-colors hover:border-light-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:border-dark-primary'
                >
                    {busy ? (
                        <LoaderCircle className='size-3.5 shrink-0 animate-spin' aria-hidden />
                    ) : (
                        <Upload className='size-3.5 shrink-0' aria-hidden />
                    )}
                    <span className='truncate'>{egg.image === null ? 'Upload' : 'Replace'}</span>
                </button>
                {egg.image !== null && (
                    <button
                        type='button'
                        disabled={busy}
                        onClick={onRemove}
                        aria-label={`Remove background for ${egg.name}`}
                        title={`Remove background for ${egg.name}`}
                        className='flex size-7 shrink-0 items-center justify-center rounded-sm border border-light-outline bg-light-surface text-light-on-surface-variant transition-colors hover:border-light-error hover:text-light-error disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant dark:hover:border-dark-error dark:hover:text-dark-error'
                    >
                        <Trash2 className='size-3.5' aria-hidden />
                    </button>
                )}
            </div>
            {problem !== '' && (
                <p role='alert' className='font-body text-body-sm text-light-error dark:text-dark-error'>
                    {problem}
                </p>
            )}
        </li>
    );
}

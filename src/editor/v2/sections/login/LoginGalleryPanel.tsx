import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudUpload, Images, Info, LoaderCircle, Trash2 } from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent } from 'react';
import { toast } from '@pterodactyl/sdk';
import { describeApiError } from '../../../../core/api/request';
import { publishSavedChange } from '../../../../core/liveSettings';
import { ConfirmDialog } from '../../../../ui/ConfirmDialog';
import { cn } from '../../../../ui/cn';
import {
    fetchLoginGallery,
    removeLoginGalleryImage,
    renameLoginGalleryImage,
    uploadLoginGalleryImage,
    type GalleryImageData,
    type LoginGalleryData,
} from '../../../editorApi';
import { toStorableImage } from '../../../themeImageUpload';
import { EditorCard, PanelEmpty, PanelError } from '../../kit';
import { GALLERY_MAX_BYTES, GALLERY_MAX_CAPTION, selectPictures } from './galleryFiles';

/*
 * Login Art Gallery — the pictures the sign-in marquee shows, uploaded against the extension's
 * login-gallery routes (multipart `file`, one request per picture, in the order they were chosen).
 * Like the Egg Images panel, every upload and removal is saved immediately.
 *
 * Any picture the browser can draw is accepted: what the panel does not store (HEIC, BMP, TIFF,
 * SVG) and anything over 2 MB is re-encoded and shrunk in the browser first, so the common
 * "unsupported format" and "too large" refusals never reach the administrator.
 */

const GALLERY_QUERY_KEY = ['plasma-editor', 'login-gallery'] as const;

export interface LoginGalleryPanelProps {
    /** `login_panel_bg_type`: the gallery only shows on the sign-in page when it is `image`. */
    readonly background: string;
    /** `login_panel_bg_image`: one uploaded image replaces the whole gallery. */
    readonly singleImage: string | null;
}

function hiddenReason(background: string, singleImage: string | null): string | null {
    if (background !== 'image') {
        return 'The sign-in panel is set to Gradient, so this art is not shown. Choose Art gallery above to use it.';
    }
    if (singleImage !== null) {
        return 'A Login panel image is set, and that single image replaces the gallery. Remove it to show these pictures.';
    }

    return null;
}

export default function LoginGalleryPanel({ background, singleImage }: LoginGalleryPanelProps) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: GALLERY_QUERY_KEY,
        queryFn: ({ signal }) => fetchLoginGallery(signal),
    });
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState<{ readonly done: number; readonly total: number } | null>(null);
    const [problems, setProblems] = useState<readonly string[]>([]);
    const [removing, setRemoving] = useState<{ readonly image: GalleryImageData; readonly position: number } | null>(
        null
    );
    const [removePending, setRemovePending] = useState(false);

    const images = list.data?.images ?? [];
    const max = list.data?.max ?? 0;
    const remaining = Math.max(0, max - images.length);
    const uploading = progress !== null;
    /** Until the gallery is known there is nothing to add to: how much fits is part of the answer. */
    const ready = list.data !== undefined;
    const full = ready && remaining === 0;
    const closed = !ready || full || uploading;
    const note = hiddenReason(background, singleImage);

    const refresh = async () => {
        publishSavedChange({ content: true });
        await queryClient.invalidateQueries({ queryKey: GALLERY_QUERY_KEY });
    };

    const add = async (chosen: readonly File[]) => {
        const { accepted, rejected } = selectPictures(chosen, remaining);
        setProblems(rejected);
        if (accepted.length === 0) return;

        const failures: string[] = [];
        let stored = 0;
        setProgress({ done: 0, total: accepted.length });
        try {
            for (const [index, file] of accepted.entries()) {
                setProgress({ done: index, total: accepted.length });
                try {
                    await uploadLoginGalleryImage(await toStorableImage(file, GALLERY_MAX_BYTES));
                    stored += 1;
                } catch (cause) {
                    // `describeApiError` answers with the panel's wording for a refused request and
                    // with the converter's own sentence when the picture never left the browser.
                    failures.push(`“${file.name}” was not uploaded. ${describeApiError(cause)}`);
                }
            }
        } finally {
            setProgress(null);
        }

        setProblems([...rejected, ...failures]);
        if (stored > 0) {
            await refresh();
            toast.success(stored === 1 ? 'Added one picture to the sign-in gallery.' : `Added ${stored} pictures.`);
        }
        if (failures.length > 0) toast.error(failures[0] ?? 'The upload failed.');
    };

    const pick = (event: ChangeEvent<HTMLInputElement>) => {
        const chosen = [...(event.currentTarget.files ?? [])];
        event.currentTarget.value = '';
        if (chosen.length > 0) void add(chosen);
    };

    const drop = (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        setDragging(false);
        if (closed) return;
        const chosen = [...event.dataTransfer.files];
        if (chosen.length > 0) void add(chosen);
    };

    const remove = async (image: GalleryImageData) => {
        setRemovePending(true);
        try {
            await removeLoginGalleryImage(image.id);
            setRemoving(null);
            await refresh();
            toast.success('Picture removed from the sign-in gallery.');
        } catch (cause) {
            toast.error(describeApiError(cause));
        } finally {
            setRemovePending(false);
        }
    };

    /** Stores a new name for one picture; the field keeps whatever the panel stored. */
    const rename = async (image: GalleryImageData, caption: string): Promise<string> => {
        try {
            const stored = await renameLoginGalleryImage(image.id, caption);
            queryClient.setQueryData<LoginGalleryData>(GALLERY_QUERY_KEY, (current) =>
                current === undefined
                    ? current
                    : {
                          ...current,
                          images: current.images.map((entry) => (entry.id === stored.id ? stored : entry)),
                      }
            );
            publishSavedChange({ content: true });

            return stored.caption;
        } catch (cause) {
            toast.error(describeApiError(cause));

            return image.caption;
        }
    };

    return (
        <EditorCard
            title='Login Art Gallery'
            hint='The pictures the sign-in marquee shows; without any, the panel shows its gradient. Upload only art you own or have permission to use.'
            action={
                <span className='shrink-0 font-mono text-mono-sm text-light-success dark:text-dark-success'>
                    Auto-saved
                </span>
            }
        >
            {note !== null && (
                <p
                    role='status'
                    className='flex items-start gap-sm rounded-sm border border-light-outline bg-light-surface px-sm py-xs font-body text-body-sm text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface-variant'
                >
                    <Info
                        className='mt-0.5 size-4 shrink-0 text-light-primary dark:text-dark-primary-text'
                        aria-hidden
                    />
                    {note}
                </p>
            )}

            <label
                onDragOver={(event) => {
                    event.preventDefault();
                    if (!closed) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={drop}
                className={cn(
                    'flex min-h-20 flex-col items-center justify-center gap-xs rounded-sm border border-dashed px-sm py-sm text-center transition-colors',
                    closed
                        ? 'cursor-not-allowed border-light-outline bg-light-surface opacity-60 dark:border-dark-outline dark:bg-dark-surface'
                        : 'cursor-pointer bg-light-surface dark:bg-dark-surface',
                    dragging
                        ? 'border-light-primary dark:border-dark-primary'
                        : 'border-light-outline hover:border-light-primary/60 dark:border-dark-outline'
                )}
            >
                {uploading ? (
                    <LoaderCircle
                        className='size-5 animate-spin text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-hidden
                    />
                ) : (
                    <CloudUpload
                        className='size-5 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        aria-hidden
                    />
                )}
                <span className='font-label text-label-sm text-light-on-surface dark:text-dark-on-surface'>
                    {uploading
                        ? `Uploading ${progress.done + 1} of ${progress.total}…`
                        : full
                          ? `The gallery holds ${max} pictures`
                          : 'Drop images or click to upload'}
                </span>
                <span className='font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant'>
                    {full
                        ? 'Remove one to add another.'
                        : ready
                          ? `Any image format · ${remaining} of ${max} slots free · large pictures are compressed here`
                          : 'Any image format; large pictures are compressed here.'}
                </span>
                <input
                    type='file'
                    accept='image/*'
                    multiple
                    disabled={closed}
                    className='sr-only'
                    aria-label='Add sign-in gallery images'
                    onChange={pick}
                />
            </label>

            {problems.length > 0 && (
                <ul role='alert' className='flex flex-col gap-xs'>
                    {problems.map((problem) => (
                        <li key={problem} className='font-body text-body-sm text-light-error dark:text-dark-error'>
                            {problem}
                        </li>
                    ))}
                </ul>
            )}

            {list.isPending ? (
                <div
                    role='status'
                    aria-busy='true'
                    aria-label='Loading the sign-in gallery'
                    className='grid grid-cols-3 gap-sm'
                >
                    {[0, 1, 2].map((index) => (
                        <span
                            key={index}
                            className='block aspect-[3/4] w-full animate-pulse rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        />
                    ))}
                </div>
            ) : list.isError ? (
                <PanelError
                    title='Could not load the sign-in gallery.'
                    message={describeApiError(list.error)}
                    onRetry={() => void list.refetch()}
                    retrying={list.isFetching}
                />
            ) : images.length === 0 ? (
                <PanelEmpty
                    icon={Images}
                    title='No gallery art yet'
                    description='Upload the pictures you have the rights to use. Until then the sign-in panel keeps its gradient.'
                />
            ) : (
                <ul className='grid grid-cols-3 gap-sm' aria-label='Sign-in gallery images'>
                    {images.map((image, index) => (
                        <GalleryCard
                            key={image.id}
                            image={image}
                            position={index + 1}
                            onRemove={() => setRemoving({ image, position: index + 1 })}
                            onRename={(caption) => rename(image, caption)}
                        />
                    ))}
                </ul>
            )}

            <ConfirmDialog
                open={removing !== null}
                onClose={() => {
                    if (!removePending) setRemoving(null);
                }}
                title={removing === null ? 'Remove this picture?' : `Remove gallery picture ${removing.position}?`}
                description='It disappears from the sign-in panel and is deleted from the panel. You can upload it again at any time.'
                confirmLabel='Remove picture'
                tone='danger'
                pending={removePending}
                onConfirm={() => {
                    if (removing !== null) void remove(removing.image);
                }}
            />
        </EditorCard>
    );
}

interface GalleryCardProps {
    readonly image: GalleryImageData;
    readonly position: number;
    readonly onRemove: () => void;
    /** Resolves to the caption as the panel stored it, which may be a shortened one. */
    readonly onRename: (caption: string) => Promise<string>;
}

/**
 * One picture: the thumbnail as the marquee crops it, the name drawn over it on the sign-in page,
 * and the way out. The name is saved when the field is left (or on Enter), never on every keypress.
 */
function GalleryCard({ image, position, onRemove, onRename }: GalleryCardProps) {
    const [draft, setDraft] = useState<string | null>(null);
    const caption = draft ?? image.caption;

    const save = async () => {
        const wanted = caption.trim();
        if (draft === null || wanted === image.caption) {
            setDraft(null);
            return;
        }
        const stored = await onRename(wanted);
        setDraft(stored === wanted ? null : stored);
    };

    return (
        <li className='flex min-w-0 flex-col gap-xs' data-plasma-gallery-image={image.id}>
            <div className='relative aspect-[3/4] overflow-hidden rounded-sm border border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface'>
                <img src={image.image} alt={`Gallery picture ${position}`} className='size-full object-cover' />
                {caption !== '' && (
                    <span className='absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-terminal/85 to-transparent px-xs pt-sm pb-xs font-title text-label-sm text-on-terminal'>
                        {caption}
                    </span>
                )}
                <button
                    type='button'
                    onClick={onRemove}
                    aria-label={`Remove gallery picture ${position}`}
                    title={`Remove gallery picture ${position}`}
                    className='absolute top-xs right-xs flex size-6 items-center justify-center rounded-sm border border-light-outline bg-light-surface/90 text-light-on-surface-variant transition-colors hover:border-light-error hover:text-light-error dark:border-dark-outline dark:bg-dark-surface/90 dark:text-dark-on-surface-variant dark:hover:border-dark-error dark:hover:text-dark-error'
                >
                    <Trash2 className='size-3.5' aria-hidden />
                </button>
            </div>
            <input
                type='text'
                value={caption}
                maxLength={GALLERY_MAX_CAPTION}
                placeholder='Name (optional)'
                aria-label={`Name of gallery picture ${position}`}
                autoComplete='off'
                onChange={(event) => setDraft(event.currentTarget.value)}
                onBlur={() => void save()}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                    if (event.key === 'Escape') setDraft(null);
                }}
                className='h-7 w-full min-w-0 rounded-sm border border-light-outline bg-light-surface px-xs text-center font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant dark:focus:border-dark-primary dark:focus:ring-dark-primary'
            />
        </li>
    );
}

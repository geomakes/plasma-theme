import { usePlasmaSettings } from '../core/themeSettings';
import { cn } from '../ui/cn';
import { artColumns, useLoginArt } from './loginGallery';
import { PosterMarquee } from './PosterMarquee';

export interface LoginArtProps {
    /** The edge that touches the form, where the art fades into the page. */
    readonly fade: 'start' | 'end';
    readonly className?: string | undefined;
}

const PANEL = 'hidden min-h-screen lg:col-span-6 lg:block';

/**
 * The login's decorative half (`login_panel_bg_type`): one uploaded image, the art gallery of the
 * Theme Editor, or the two-colour gradient.
 */
export function LoginArt({ fade, className }: LoginArtProps) {
    const { login_panel_bg_type: type, login_panel_bg_image: image } = usePlasmaSettings();
    const classes = cn(fade === 'start' ? 'plasma-login-fade-start' : 'plasma-login-fade-end', className);

    if (type !== 'image') return <GradientArt className={classes} />;

    if (typeof image === 'string' && image.trim() !== '') {
        return (
            <aside
                aria-hidden='true'
                className={cn(PANEL, 'bg-cover bg-center', classes)}
                style={{ backgroundImage: `url(${JSON.stringify(image)})` }}
                data-plasma-login-image=''
            />
        );
    }

    return <GalleryArt className={classes} />;
}

/** The theme ships no artwork, so a panel without uploads (or whose gallery fails) shows the gradient. */
function GalleryArt({ className }: { readonly className: string }) {
    const art = useLoginArt();

    // Empty until the answer arrives: painting the gradient first would flash behind the pictures.
    if (art.isPending) return <aside aria-hidden='true' className={cn(PANEL, className)} />;

    const columns = artColumns(art.data ?? []);
    if (columns.length === 0) return <GradientArt className={className} />;

    return <PosterMarquee columns={columns} className={className} />;
}

function GradientArt({ className }: { readonly className: string }) {
    const { login_panel_gradient_start: start, login_panel_gradient_end: end } = usePlasmaSettings();

    return (
        <aside
            aria-hidden='true'
            className={cn(PANEL, className)}
            style={{ backgroundImage: `linear-gradient(135deg, ${start}, ${end})` }}
            data-plasma-login-gradient=''
        />
    );
}

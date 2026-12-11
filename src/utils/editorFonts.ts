const EXTRA_EDITOR_FONTS_LINK_ID = 'tiqsey-editor-extra-fonts';

const EXTRA_EDITOR_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Dancing+Script:wght@400;700&family=Fira+Code:wght@400;500;600&family=Great+Vibes&family=Inter:wght@400;500;600;700&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Montserrat:wght@400;500;600;700&family=Open+Sans:ital,wght@0,400;0,600;0,700;1,400&family=Oswald:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&family=Pacifico&family=Playfair+Display:ital,wght@0,600..900;1,600..900&family=Poppins:wght@400;500;600;700&family=Raleway:wght@400;500;600;700&family=Roboto:wght@400;500;700&family=Satisfy&family=Space+Grotesk:wght@400;500;600;700&display=swap';

/**
 * Lazily injects the extended Google Fonts stylesheet used only by the blog
 * article viewer and rich-text WYSIWYG editor, keeping initial storefront and
 * admin loads fast and non-blocking.
 */
export function ensureEditorFontsLoaded(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(EXTRA_EDITOR_FONTS_LINK_ID)) return;

  const link = document.createElement('link');
  link.id = EXTRA_EDITOR_FONTS_LINK_ID;
  link.rel = 'stylesheet';
  link.href = EXTRA_EDITOR_FONTS_URL;
  document.head.appendChild(link);
}

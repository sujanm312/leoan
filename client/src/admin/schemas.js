// Field definitions that drive the admin forms. Add a new section type here + a component in SectionRenderer.
import { IMAGE_FX_OPTIONS } from '../lib/scrollFx.js';
import { SOCIAL_PLATFORMS } from '../components/SocialIcon.jsx';

const POSITIONS = [
  ['bottom-center', 'Bottom centre'],
  ['center', 'Centre'],
  ['bottom-left', 'Bottom left'],
  ['bottom-right', 'Bottom right'],
  ['center-left', 'Centre left'],
];

const textFields = [
  { key: 'eyebrow', label: 'Small heading (above title)', type: 'text' },
  { key: 'title', label: 'Title', type: 'text' },
  { key: 'titleAccent', label: 'Gold italic word(s) in title', type: 'text', help: 'Type a word from the title — it shows in gold italic.' },
];

export const SECTION_TYPES = {
  videoHero: {
    name: 'Video banner',
    fields: [
      { key: 'videoDesktop', label: 'Video (desktop)', type: 'media', accept: 'video/*' },
      { key: 'videoSmall', label: 'Lighter video (720p) for laptops, phones & slow internet', type: 'media', accept: 'video/*', help: 'Uploaded videos are compressed automatically and a 720p copy is made for you.' },
      { key: 'videoMobile', label: '📱 Phone video (portrait, optional)', type: 'media', accept: 'video/*' },
      { key: 'mobileImage', label: '📱 Phone image (shown on phones instead of the film when there is no phone video)', type: 'media', accept: 'image/*' },
      { key: 'poster', label: 'Poster image (shown while video loads)', type: 'media', accept: 'image/*' },
      ...textFields,
      { key: 'subtitle', label: 'Description', type: 'textarea' },
      { key: 'ctaLabel', label: 'Button text', type: 'text' },
      { key: 'ctaLink', label: 'Button link', type: 'text' },
      { key: 'ctaSecondaryLabel', label: 'Second button text (optional)', type: 'text' },
      { key: 'ctaSecondaryLink', label: 'Second button link', type: 'text' },
      { key: 'textPosition', label: 'Text position', type: 'select', options: POSITIONS },
      { key: 'textColor', label: 'Text colour', type: 'color' },
      { key: 'overlay', label: 'Dark shade on video', type: 'range', min: 0, max: 0.8, step: 0.05 },
    ],
    defaults: {
      videoDesktop: '', videoSmall: '', videoMobile: '', poster: '', eyebrow: '', title: 'New Video Banner', titleAccent: '', subtitle: '',
      ctaLabel: 'Discover', ctaLink: '/', ctaSecondaryLabel: '', ctaSecondaryLink: '', textPosition: 'bottom-center', textColor: '#FFFFFF', overlay: 0.35,
    },
  },
  banner: {
    name: 'Full-screen image',
    fields: [
      { key: 'image', label: 'Image (desktop)', type: 'media', accept: 'image/*' },
      { key: 'mobileImage', label: '📱 Phone image (portrait, about 1080 × 2340)', type: 'media', accept: 'image/*' },
      { key: 'video', label: 'Or a video instead of the image (optional)', type: 'media', accept: 'video/*' },
      ...textFields,
      { key: 'text', label: 'Description', type: 'textarea' },
      { key: 'ctaLabel', label: 'Button text', type: 'text' },
      { key: 'ctaLink', label: 'Button link', type: 'text' },
      { key: 'textPosition', label: 'Text position', type: 'select', options: POSITIONS },
      { key: 'textColor', label: 'Text colour', type: 'color' },
      { key: 'overlay', label: 'Dark shade on image', type: 'range', min: 0, max: 0.8, step: 0.05 },
      { key: 'scrollEffect', label: 'Scroll effect on the image', type: 'select', options: IMAGE_FX_OPTIONS },
    ],
    defaults: {
      image: '', mobileImage: '', video: '', eyebrow: '', title: 'New Banner', titleAccent: '', text: '',
      ctaLabel: 'Discover', ctaLink: '/', textPosition: 'bottom-center', textColor: '#FFFFFF', overlay: 0.25, scrollEffect: 'zoomOut',
    },
  },
  text: {
    name: 'Text block',
    fields: [
      ...textFields,
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'ctaLabel', label: 'Button text', type: 'text' },
      { key: 'ctaLink', label: 'Button link', type: 'text' },
      { key: 'background', label: 'Background colour', type: 'color' },
    ],
    defaults: { eyebrow: 'The Maison', title: 'A New Chapter', titleAccent: 'Chapter', text: '', ctaLabel: '', ctaLink: '', background: '#FFFFFF' },
  },
  services: {
    name: 'Service cards',
    fields: [
      ...textFields,
      { key: 'intro', label: 'Intro text', type: 'textarea' },
      {
        key: 'cards', label: 'Cards', type: 'list', itemName: 'Card',
        fields: [
          { key: 'image', label: 'Image', type: 'media', accept: 'image/*' },
          { key: 'title', label: 'Title', type: 'text' },
          { key: 'text', label: 'Text', type: 'textarea' },
          { key: 'linkLabel', label: 'Link text', type: 'text' },
          { key: 'link', label: 'Link', type: 'text' },
        ],
        newItem: { image: '', title: 'New card', text: '', linkLabel: 'Discover', link: '/' },
      },
    ],
    defaults: { eyebrow: '', title: 'Our Services', titleAccent: '', intro: '', cards: [] },
  },
  instagram: {
    name: 'Instagram feed',
    fields: [
      ...textFields,
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'handle', label: 'Instagram handle (e.g. @leon)', type: 'text' },
      { key: 'profileUrl', label: 'Instagram profile link (Follow button)', type: 'text' },
      { key: 'count', label: 'How many posts to show', type: 'select', options: [[3, '3'], [6, '6'], [9, '9'], [12, '12']].map(([v, l]) => [v, l]) },
      { key: 'layout', label: 'Layout', type: 'select', options: [['grid', 'One row of 6'], ['large', 'Large — 3 per row']] },
      { key: 'background', label: 'Background colour', type: 'color' },
      { key: 'scrollEffect', label: 'Scroll effect on photos', type: 'select', options: IMAGE_FX_OPTIONS.filter(([k]) => k !== 'reveal') },
      {
        key: 'posts', label: 'Posts shown when Instagram is not connected', type: 'list', itemName: 'Post',
        help: 'Connect Instagram in Admin → Instagram to show your live feed instead.',
        fields: [
          { key: 'image', label: 'Image', type: 'media', accept: 'image/*' },
          { key: 'link', label: 'Link to the post', type: 'text' },
          { key: 'caption', label: 'Caption', type: 'text' },
        ],
        newItem: { image: '', link: 'https://www.instagram.com/', caption: '' },
      },
    ],
    defaults: { eyebrow: '@leon', title: 'Follow the Glow', titleAccent: 'Glow', text: '', handle: '@leon', profileUrl: 'https://www.instagram.com/', count: 6, layout: 'grid', scrollEffect: 'zoomIn', posts: [] },
  },
  newsletter: {
    name: 'Newsletter',
    fields: [
      { key: 'accentImage', label: 'Small picture beside the text (e.g. the LEON cub — transparent PNG/WebP works best)', type: 'media', accept: 'image/*' },
      { key: 'accentSide', label: 'Small picture side', type: 'select', options: [['left', 'Left'], ['right', 'Right']] },
      { key: 'image', label: 'Big photo (makes a half-photo / half-text layout — leave empty for the slim green band)', type: 'media', accept: 'image/*' },
      { key: 'mobileImage', label: '📱 Phone photo (portrait, optional)', type: 'media', accept: 'image/*' },
      { key: 'imageSide', label: 'Photo side', type: 'select', options: [['left', 'Left'], ['right', 'Right']] },
      { key: 'eyebrow', label: 'Small heading', type: 'text' },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'buttonLabel', label: 'Button text', type: 'text' },
    ],
    defaults: { image: '', imageSide: 'left', eyebrow: '', title: 'Subscribe to our Newsletter', text: '', buttonLabel: 'Subscribe' },
  },
};

export const HEADER_FIELDS = [
  { key: 'logo', label: 'Logo', type: 'media', accept: 'image/*' },
  { key: 'logoAlt', label: 'Brand name (logo alt text)', type: 'text' },
  { key: 'cubPeek', label: 'Lion cub animation over the logo', type: 'toggle' },
  { key: 'transparentOnHero', label: 'Transparent header over the first video banner', type: 'toggle' },
  { key: 'showAccount', label: 'Show account icon', type: 'toggle' },
  { key: 'showWishlist', label: 'Show wishlist icon', type: 'toggle' },
  { key: 'showCart', label: 'Show bag icon', type: 'toggle' },
];

export const ANNOUNCEMENT_FIELDS = [
  { key: 'enabled', label: 'Show announcement bar above header', type: 'toggle' },
  { key: 'text', label: 'Text', type: 'text' },
  { key: 'link', label: 'Link (optional)', type: 'text' },
];

export const FOOTER_FIELDS = [
  {
    key: 'columns', label: 'Link columns', type: 'list', itemName: 'Column',
    fields: [
      { key: 'title', label: 'Column title', type: 'text' },
      {
        key: 'links', label: 'Links', type: 'list', itemName: 'Link',
        fields: [{ key: 'label', label: 'Label', type: 'text' }, { key: 'link', label: 'Link', type: 'text' }],
        newItem: { label: 'New link', link: '/' },
      },
    ],
    newItem: { title: 'New column', links: [] },
  },
  { key: 'copyright', label: 'Copyright line', type: 'text' },
  { key: 'legal', label: 'Legal line', type: 'text' },
];

export const THEME_FIELDS = [
  { key: 'primary', label: 'Brand green', type: 'color' },
  { key: 'accent', label: 'Gold accent', type: 'color' },
  { key: 'headerBg', label: 'Header background', type: 'color' },
  { key: 'snow', label: 'Snow effect', type: 'select', options: [['auto', 'Automatic (December – February)'], ['on', 'Always on'], ['off', 'Off']] },
  { key: 'snowDensity', label: 'Snow amount', type: 'select', options: [['light', 'Light'], ['normal', 'Normal'], ['heavy', 'Heavy']] },
];

export const SOCIAL_FIELDS = [
  {
    key: 'social', label: 'Social media links (shown as icons in the footer)', type: 'list', itemName: 'Social link',
    fields: [
      { key: 'platform', label: 'Platform', type: 'select', options: SOCIAL_PLATFORMS },
      { key: 'label', label: 'Name', type: 'text' },
      { key: 'url', label: 'Link', type: 'text' },
      { key: 'enabled', label: 'Show on the site', type: 'toggle' },
    ],
    newItem: { platform: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/', enabled: true },
  },
];

const TILE = { key: 'tiles', label: 'Image tiles', type: 'list', itemName: 'Tile',
  fields: [{ key: 'image', label: 'Image', type: 'media', accept: 'image/*' }, { key: 'label', label: 'Caption', type: 'text' }, { key: 'link', label: 'Link', type: 'text' }],
  newItem: { image: '', label: 'New tile', link: '/shop' } };

export const MENU_FIELDS = [
  {
    key: 'menu', label: 'Main menu', type: 'list', itemName: 'Menu item',
    help: 'Items with tabs open a mega menu (desktop) and a slide-in sub-menu (mobile). Items without tabs are plain links.',
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'link', label: 'Link (“View all” on mobile)', type: 'text' },
      { key: 'autoCategories', label: 'Add categories automatically (each category ticked “Show in menu” becomes a tab)', type: 'toggle' },
      {
        key: 'panels', label: 'Mega menu tabs', type: 'list', itemName: 'Tab',
        fields: [{ key: 'label', label: 'Tab name', type: 'text' }, { key: 'link', label: '“View all” link', type: 'text' }, TILE],
        newItem: { label: 'New tab', link: '/shop', tiles: [] },
      },
      {
        key: 'inspire', label: '“Be inspired” links under the tiles', type: 'group',
        fields: [
          { key: 'title', label: 'Heading', type: 'text' },
          { key: 'links', label: 'Links', type: 'list', itemName: 'Link', fields: [{ key: 'label', label: 'Label', type: 'text' }, { key: 'link', label: 'Link', type: 'text' }], newItem: { label: 'New link', link: '/' } },
        ],
      },
    ],
    newItem: { label: 'New item', link: '/shop', panels: [], inspire: { title: 'Be Inspired', links: [] } },
  },
  {
    key: 'utilityLinks', label: 'Mobile menu — coloured bottom links', type: 'list', itemName: 'Link',
    fields: [
      { key: 'label', label: 'Label', type: 'text' },
      { key: 'link', label: 'Link (empty = text only)', type: 'text' },
      { key: 'icon', label: 'Icon', type: 'select', options: [['pin', 'Location'], ['phone', 'Contact'], ['bell', 'Services']] },
    ],
    newItem: { label: 'New link', link: '/', icon: 'phone' },
  },
];

// ---------- store settings pages ----------
export const SETTINGS_PAGES = {
  payments: [
    { key: 'payments', type: 'group', label: '', fields: [
      { key: 'razorpay', type: 'group', label: 'Razorpay — UPI, cards, net banking', fields: [
        { key: 'enabled', label: 'Accept online payments with Razorpay', type: 'toggle' },
        { key: 'keyId', label: 'Key ID (starts with rzp_test_ or rzp_live_)', type: 'text' },
        { key: 'keySecret', label: 'Key Secret', type: 'secret', help: 'Stored only on the server. Leave the dots to keep the saved secret.' },
        { key: 'webhookSecret', label: 'Webhook secret', type: 'secret', help: 'Razorpay Dashboard → Settings → Webhooks → add your-site.com/api/razorpay/webhook with events payment.captured, payment.failed, order.paid.' },
        { key: 'brandColor', label: 'Colour of the payment window', type: 'color' },
      ] },
      { key: 'cod', type: 'group', label: 'Cash on delivery', fields: [
        { key: 'enabled', label: 'Offer cash on delivery', type: 'toggle' },
        { key: 'label', label: 'Name shown at checkout', type: 'text' },
        { key: 'note', label: 'Note', type: 'text' },
      ] },
    ] },
  ],
  shipping: [
    { key: 'shipping', type: 'group', label: '', fields: [
      { key: 'freeAbove', label: 'Free delivery on orders above ₹', type: 'number' },
      { key: 'flatRate', label: 'Delivery charge below that ₹', type: 'number' },
      { key: 'note', label: 'Delivery note (checkout & product page)', type: 'textarea' },
    ] },
  ],
  checkout: [
    { key: 'cart', type: 'group', label: 'Shopping bag page', fields: [
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'emptyText', label: 'Text when the bag is empty', type: 'text' },
      { key: 'note', label: 'Note under the items', type: 'text' },
    ] },
    { key: 'checkout', type: 'group', label: 'Checkout & thank-you page', fields: [
      { key: 'title', label: 'Checkout title', type: 'text' },
      { key: 'termsText', label: 'Terms text under the button', type: 'textarea' },
      { key: 'termsLink', label: 'Terms link', type: 'text' },
      { key: 'thankYouTitle', label: 'Thank-you title', type: 'text' },
      { key: 'thankYouText', label: 'Thank-you text', type: 'textarea' },
    ] },
  ],
  productPage: [
    { key: 'productPage', type: 'group', label: '', fields: [
      { key: 'show3dFirst', label: 'Show the 360° 3D view first (products with a 3D model)', type: 'toggle' },
      { key: 'perks', label: 'Small promises under Add to bag', type: 'stringList' },
      { key: 'accordions', label: 'Extra sections (after Description & Specifications)', type: 'list', itemName: 'Section',
        fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text', type: 'textarea' }], newItem: { title: 'New section', text: '' } },
      { key: 'findSize', type: 'group', label: '“Find your size” panel — words', fields: [
        { key: 'linkLabel', label: 'Link text beside the sizes', type: 'text' },
        { key: 'title', label: 'Panel title', type: 'text' },
        { key: 'tabRecommended', label: 'First tab', type: 'text' },
        { key: 'tabYours', label: 'Second tab', type: 'text' },
        { key: 'selectLabel', label: 'Heading above the size table', type: 'text' },
        { key: 'ctaLabel', label: 'Button text once a size is picked', type: 'text' },
        { key: 'chooseLabel', label: 'Button text before a size is picked', type: 'text' },
      ] },
      { key: 'sizeGuides', label: 'Size guides (one per category)', type: 'list', itemName: 'Size guide',
        help: 'A product with a Size option shows the guide whose categories include its category.',
        fields: [
          { key: 'label', label: 'Name (for you)', type: 'text' },
          { key: 'categories', label: 'Category slugs, comma separated (e.g. bracelets)', type: 'text' },
          { key: 'unit', label: 'Measurements are in', type: 'select', options: [['cm', 'Centimetres'], ['mm', 'Millimetres'], ['inch', 'Inches']] },
          { key: 'allowToggle', label: 'Show the CM / INCH switch', type: 'toggle' },
          { key: 'recIntro', label: 'First tab — intro text', type: 'textarea' },
          { key: 'measureTitle', label: 'Table: left column title', type: 'text' },
          { key: 'sizeTitle', label: 'Table: middle column title', type: 'text' },
          { key: 'standards', label: 'Third column — size standards to switch between (leave empty for no third column)', type: 'list', itemName: 'Standard',
            titleOf: (s) => s.label || s.key,
            fields: [{ key: 'key', label: 'Key (eu, usa, uk or jp — matches the row fields below)', type: 'text' }, { key: 'label', label: 'Name shown in the switch', type: 'text' }],
            newItem: { key: '', label: '' } },
          { key: 'rows', label: 'Table rows (the size must match the product’s size name exactly to be clickable)', type: 'list', itemName: 'Row',
            titleOf: (r) => `${r.text || `${r.from ?? ''}${Number(r.to) > 0 ? `–${r.to}` : ''}`} → ${r.size || '?'}`,
            fields: [
              { key: 'from', label: 'From (number)', type: 'number' },
              { key: 'to', label: 'To (number, 0 = single value)', type: 'number' },
              { key: 'text', label: 'Or a description instead of numbers', type: 'text' },
              { key: 'size', label: 'Size', type: 'text' },
              { key: 'eu', label: 'EU size', type: 'text' },
              { key: 'usa', label: 'USA size', type: 'text' },
              { key: 'uk', label: 'UK size', type: 'text' },
              { key: 'jp', label: 'Japan size', type: 'text' },
            ], newItem: { from: 0, to: 0, text: '', size: '', eu: '', usa: '', uk: '', jp: '' } },
          { key: 'yourIntro', label: 'Second tab — intro text', type: 'textarea' },
          { key: 'sections', label: 'Second tab — sections (title, text, bullet list, text after the list; **word** = bold)', type: 'list', itemName: 'Section',
            titleOf: (s) => s.title || 'Section',
            fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'text', label: 'Text (one paragraph per line)', type: 'textarea' },
              { key: 'list', label: 'Bullet points', type: 'stringList' }, { key: 'after', label: 'Text after the bullets', type: 'textarea' }],
            newItem: { title: '', text: '', list: [], after: '' } },
          { key: 'stepsTitle', label: 'Steps title', type: 'text' },
          { key: 'steps', label: 'Steps (numbered)', type: 'stringList' },
          { key: 'printText', label: 'Printable sizer sentence', type: 'text' },
          { key: 'printLabel', label: 'Printable sizer link text', type: 'text' },
          { key: 'printFile', label: 'Printable sizer file (PDF or image)', type: 'media' },
          { key: 'tipsTitle', label: 'Tips title', type: 'text' },
          { key: 'tips', label: 'Tips (bullets)', type: 'stringList' },
        ],
        newItem: { label: 'New guide', categories: '', unit: 'cm', allowToggle: true, recIntro: '', measureTitle: 'Measurement', sizeTitle: 'Size', rows: [], yourIntro: '', stepsTitle: 'How to measure', steps: [], printText: '', printLabel: '', printFile: '', tipsTitle: 'Measuring tips', tips: [] } },
      { key: 'sizeGuide', label: 'Fallback size text (products without a guide above; one paragraph per line)', type: 'textarea' },
      { key: 'advisorLabel', label: 'Advisor link text', type: 'text' },
      { key: 'advisorLink', label: 'Advisor link (WhatsApp or page)', type: 'text' },
    ] },
  ],
  marketing: [
    { key: 'integrations', type: 'group', label: '', fields: [
      { key: 'metaPixelId', label: 'Meta (Facebook) Pixel ID', type: 'text', help: 'From Meta Events Manager. Tracks PageView, ViewContent, AddToCart, InitiateCheckout and Purchase automatically.' },
      { key: 'googleAnalyticsId', label: 'Google Analytics 4 ID (G-XXXXXXX)', type: 'text' },
      { key: 'googleSiteVerification', label: 'Google Search Console verification code', type: 'text', help: 'Search Console → Add property → HTML tag: paste the code from content="…" (or the whole <meta> tag).' },
      { key: 'headCode', label: 'Code inside <head> (every page)', type: 'code', placeholder: '<!-- verification tags, scripts, styles -->', wide: true },
      { key: 'bodyStartCode', label: 'Code right after <body> opens', type: 'code', placeholder: '<!-- e.g. Google Tag Manager noscript -->', wide: true },
      { key: 'bodyEndCode', label: 'Code before </body> closes (footer)', type: 'code', placeholder: '<!-- chat widgets, extra scripts -->', wide: true },
    ] },
  ],
  instagram: [
    { key: 'instagram', type: 'group', label: '', fields: [
      { key: 'accessToken', label: 'Instagram access token', type: 'secret', help: 'Meta for Developers → your app → Instagram → “API setup with Instagram login” → Generate token for your professional account. Paste the long-lived token here; it shows your latest posts in the Instagram section.' },
      { key: 'cacheMinutes', label: 'Refresh feed every (minutes)', type: 'number' },
    ] },
  ],
  chat: [
    { key: 'chat', type: 'group', label: '', fields: [
      { key: 'enabled', label: 'Show the “Contact us” chat button on every page', type: 'toggle' },
      { key: 'buttonLabel', label: 'Button text', type: 'text' },
      { key: 'title', label: 'Panel title', type: 'text' },
      { key: 'greeting', label: 'Greeting', type: 'textarea' },
      { key: 'whatsapp', label: 'WhatsApp number (country code + number, digits only)', type: 'text' },
      { key: 'whatsappMessage', label: 'Ready-made WhatsApp message', type: 'text' },
      { key: 'email', label: 'Email address shown under the email form', type: 'text' },
      { key: 'appointmentIntro', label: 'Appointment form intro', type: 'textarea' },
      { key: 'appointmentModes', label: 'Appointment types', type: 'stringList' },
      { key: 'appointmentTimes', label: 'Time slots', type: 'stringList' },
      { key: 'closedDays', label: 'Closed on (day names, e.g. Sunday)', type: 'text' },
    ] },
  ],
  offer: [
    { key: 'offerPopup', type: 'group', label: '', fields: [
      { key: 'enabled', label: 'Show the offer popup', type: 'toggle' },
      { key: 'image', label: 'Banner image', type: 'media', accept: 'image/*' },
      { key: 'eyebrow', label: 'Small heading', type: 'text' },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'code', label: 'Offer code (optional — customers can tap to copy)', type: 'text' },
      { key: 'ctaLabel', label: 'Button text', type: 'text' },
      { key: 'ctaLink', label: 'Button link', type: 'text' },
      { key: 'pages', label: 'Show on', type: 'select', options: [['home', 'Home page only'], ['all', 'Every page (not bag/checkout)']] },
      { key: 'delaySeconds', label: 'Open after (seconds)', type: 'number' },
      { key: 'frequency', label: 'Show again', type: 'select', options: [['session', 'Once per visit'], ['day', 'Once a day'], ['week', 'Once a week'], ['always', 'Every time (for testing)']] },
    ] },
  ],
  accounts: [
    { key: 'accounts', type: 'group', label: '', fields: [
      { key: 'otp', type: 'group', label: 'Mobile OTP verification', fields: [
        { key: 'enabled', label: 'Ask for an SMS code at sign-up and log-in', type: 'toggle' },
        { key: 'provider', label: 'SMS provider', type: 'select', options: [
          ['console', 'Test mode — code is shown on screen & server log'],
          ['secureotp', 'SecureOTP (api.secureotp.cc)'],
          ['msg91_widget', 'MSG91 OTP Widget (Client + Server Verification)'],
          ['msg91', 'MSG91 SendOTP API'],
        ] },
        { key: 'apiKey', label: 'SMS API Key (SecureOTP) / AuthKey (MSG91)', type: 'secret' },
        { key: 'appName', label: 'App name (SecureOTP, no spaces)', type: 'text' },
        { key: 'widgetId', label: 'MSG91 Widget ID', type: 'text' },
        { key: 'tokenAuth', label: 'MSG91 Widget Token Auth (from Client Side Integration)', type: 'text' },
        { key: 'templateId', label: 'OTP template ID (MSG91 SendOTP API only)', type: 'text' },
      ] },
    ] },
  ],
  currencies: [
    { key: 'location', type: 'group', label: 'Visitor location', fields: [
      { key: 'ask', label: 'Ask new visitors for their location (to show their currency)', type: 'toggle' },
      { key: 'fallbackCurrency', label: 'Currency for countries not listed below (code, e.g. USD)', type: 'text' },
    ] },
    { key: 'currencies', label: 'Currencies', type: 'list', itemName: 'Currency',
      help: 'Rate = how many rupees one unit is worth. Prices are converted from rupees and rounded — or set an exact price per currency on each product (Products → Options & variants).',
      fields: [
        { key: 'code', label: 'Currency code (ISO, e.g. GBP)', type: 'text' },
        { key: 'name', label: 'Name', type: 'text' },
        { key: 'countries', label: 'Countries (2-letter codes, comma separated, e.g. GB or DE,FR,IT)', type: 'text' },
        { key: 'rate', label: '1 unit = how many ₹', type: 'number' },
        { key: 'roundTo', label: 'Round prices to the nearest', type: 'number' },
        { key: 'enabled', label: 'Use this currency', type: 'toggle' },
      ],
      newItem: { code: 'JPY', name: 'Japanese Yen', countries: 'JP', rate: 0.56, roundTo: 100, enabled: true } },
  ],
  adminLook: [
    { key: 'adminLogin', type: 'group', label: '', fields: [
      { key: 'background', label: 'Background image or video', type: 'media', accept: 'image/*,video/*' },
      { key: 'darkness', label: 'Darken the background', type: 'range', min: 0, max: 0.85, step: 0.05 },
    ] },
  ],
  store: [
    { key: 'preview', type: 'group', label: 'Client preview', fields: [
      { key: 'homeOnly', label: 'Show only the home page (all other pages are switched off)', type: 'toggle' },
      { key: 'openShop', label: '…but keep the shop, category and product pages open', type: 'toggle' },
      { key: 'message', label: 'Message shown when someone clicks a link to another page', type: 'text' },
    ] },
    { key: 'store', type: 'group', label: '', fields: [
      { key: 'name', label: 'Store name (shown in the payment window)', type: 'text' },
      { key: 'email', label: 'Contact email', type: 'text' },
      { key: 'phone', label: 'Contact phone', type: 'text' },
      { key: 'whatsapp', label: 'WhatsApp number (with country code)', type: 'text' },
    ] },
  ],
};

export const CATEGORY_FIELDS = [
  { key: 'list', label: 'Categories', type: 'list', itemName: 'Category',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'slug', label: 'URL slug (/category/…)', type: 'text' },
      { key: 'image', label: 'Header image', type: 'media', accept: 'image/*' },
      { key: 'intro', label: 'Intro text', type: 'textarea' },
      { key: 'showInMenu', label: 'Show in menu', type: 'toggle' },
      {
        key: 'subcategories', label: 'Sub-categories (shown when hovering this category in Jewellery)', type: 'list', itemName: 'Sub-category',
        fields: [
          { key: 'name', label: 'Sub-category name (e.g. LE LIEN, Rings)', type: 'text' },
          { key: 'collection', label: 'Product collection to open (leave empty for all in category)', type: 'text' },
          { key: 'image', label: 'Menu card photo', type: 'media', accept: 'image/*' },
          { key: 'bannerImage', label: 'Page banner image (optional)', type: 'media', accept: 'image/*' },
          { key: 'intro', label: 'Page intro text (optional)', type: 'textarea' },
        ],
        newItem: { name: 'New sub-category', collection: '', image: '', bannerImage: '', intro: '' },
      },
    ],
    newItem: { name: 'New category', slug: 'new-category', image: '', intro: '', showInMenu: true, subcategories: [] } },
];

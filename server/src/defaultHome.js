// Seed content for the home page. Everything here is editable from /admin.
export const defaultHome = {
  "theme": {
    "primary": "#143F1B",
    "accent": "#B08D57",
    "headerBg": "#F7F7F7",
    "snow": "auto",
    "snowDensity": "normal"
  },
  "header": {
    "logo": "/uploads/leon-logo-main.png",
    "logoAlt": "LEON",
    "transparentOnHero": false,
    "announcement": {
      "enabled": false,
      "text": "Complimentary shipping on orders above ₹10,000",
      "link": ""
    },
    "menu": [
      {
        "label": "Home",
        "link": "/",
        "panels": []
      },
      {
        "label": "High Jewellery",
        "link": "/shop",
        "panels": [
          {
            "label": "Collections",
            "link": "/shop",
            "tiles": [
              {
                "label": "EON",
                "image": "/uploads/products/yg1-1.webp",
                "link": "/shop?collection=EON"
              },
              {
                "label": "AXIS",
                "image": "/uploads/products/leon-axis-earring-plain-yellow-gold-hero-18k.webp",
                "link": "/shop?collection=AXIS"
              },
              {
                "label": "Rose Gold Edit",
                "image": "/uploads/products/rg1-1.webp",
                "link": "/shop?colour=Rose%20Gold"
              },
              {
                "label": "White Gold Edit",
                "image": "/uploads/products/eon-necklace-white-gold-finish-1.webp",
                "link": "/shop?colour=White%20Gold"
              }
            ]
          }
        ],
        "inspire": {
          "title": "Be Inspired",
          "links": [
            {
              "label": "The LEON Icons",
              "link": "/shop"
            },
            {
              "label": "Gifts for Her",
              "link": "/shop?sort=featured"
            },
            {
              "label": "LEON Care",
              "link": "/care"
            },
            {
              "label": "Book an Appointment",
              "link": "/contact"
            }
          ]
        },
        "autoCategories": true
      },
      {
        "label": "Contact Us",
        "link": "/contact",
        "panels": []
      }
    ],
    "showAccount": true,
    "showWishlist": true,
    "showCart": true,
    "utilityLinks": [
      {
        "label": "Contact",
        "icon": "phone",
        "link": "/contact"
      },
      {
        "label": "Services",
        "icon": "bell",
        "link": "/services"
      }
    ],
    "cubPeek": true,
    "cubAnchor": 0.319
  },
  "sections": [
    {
      "id": "hero",
      "type": "videoHero",
      "visible": true,
      "videoDesktop": "/uploads/hero-placeholder.mp4",
      "videoMobile": "",
      "poster": "/uploads/hero-poster.jpg",
      "overlay": 0.35,
      "eyebrow": "The Winter Collection",
      "title": "Elevate Every Moment",
      "titleAccent": "Every",
      "subtitle": "The EON Bracelet — a celebration of timeless design, created to become part of your legacy.",
      "ctaLabel": "Discover",
      "ctaLink": "/product/eon-bracelet",
      "ctaSecondaryLabel": "",
      "ctaSecondaryLink": "",
      "textPosition": "bottom-center",
      "textColor": "#FFFFFF",
      "mobileImage": "/uploads/leon-banner-mobile-winter.webp"
    },
    {
      "id": "crafted",
      "type": "banner",
      "scrollEffect": "zoomOut",
      "visible": true,
      "image": "/uploads/leon-banner-crafted-to-shine-v3.webp",
      "mobileImage": "/uploads/leon-banner-crafted-to-shine-mobile.webp",
      "video": "",
      "overlay": 0.25,
      "eyebrow": "EON Collection",
      "title": "Crafted to Shine",
      "titleAccent": "Shine",
      "text": "Where contemporary design meets timeless craftsmanship for a look that never fades.",
      "ctaLabel": "Discover",
      "ctaLink": "/product/eon-bracelet",
      "textPosition": "bottom-center",
      "textColor": "#FFFFFF"
    },
    {
      "id": "timeless",
      "type": "banner",
      "scrollEffect": "zoomIn",
      "visible": true,
      "image": "/uploads/leon-banner-timeless-elegance-v3.webp",
      "mobileImage": "/uploads/leon-banner-timeless-elegance-mobile.webp",
      "video": "",
      "overlay": 0.25,
      "eyebrow": "Rose Gold Finish",
      "title": "Timeless Elegance",
      "titleAccent": "Elegance",
      "text": "A delicate expression of grace and sophistication, crafted to elevate every moment with effortless beauty.",
      "ctaLabel": "Discover",
      "ctaLink": "/product/eon-bracelet",
      "textPosition": "bottom-center",
      "textColor": "#FFFFFF"
    },
    {
      "id": "glow",
      "type": "banner",
      "scrollEffect": "drift",
      "visible": true,
      "image": "/uploads/leon-banner-4.webp",
      "mobileImage": "/uploads/leon-banner-4-mobile.webp",
      "video": "",
      "overlay": 0.25,
      "eyebrow": "EON Earrings",
      "title": "Follow the Glow",
      "titleAccent": "Glow",
      "text": "Sculpted earrings with a quiet radiance, made to light up every winter evening and every moment after.",
      "ctaLabel": "Discover",
      "ctaLink": "/product/eon-earrings",
      "textPosition": "bottom-center",
      "textColor": "#FFFFFF"
    },
    {
      "id": "services",
      "type": "services",
      "visible": true,
      "eyebrow": "At Your Service",
      "title": "Our Services",
      "intro": "Our client advisors are here to guide you through the world of LEON — from choosing your first creation to finding the perfect gift for someone you love.",
      "cards": [
        {
          "image": "/uploads/products/chatgpt-image-aug-6-2026-at-02-00-16-pm.webp",
          "title": "Book an Appointment",
          "text": "Discover our creations in person, at a time that suits you, with an advisor dedicated entirely to you.",
          "linkLabel": "Make an appointment",
          "link": "/services"
        },
        {
          "image": "/uploads/products/gs9-1.webp",
          "title": "About Us",
          "text": "Every LEON creation is guided by timeless design, exceptional craftsmanship and the enduring beauty of simplicity.",
          "linkLabel": "Read more",
          "link": "/about"
        },
        {
          "image": "/uploads/products/rg5.webp",
          "title": "LEON Care",
          "text": "Keep your creations radiant for years to come with our guide to cleaning, storing and caring for your jewellery.",
          "linkLabel": "Discover care tips",
          "link": "/care"
        }
      ]
    },
    {
      "id": "instagram",
      "type": "instagram",
      "visible": false,
      "eyebrow": "@leon",
      "title": "Follow the Glow",
      "titleAccent": "Glow",
      "text": "Moments from the house of LEON — share yours with #LEONJewellery",
      "handle": "@leon",
      "profileUrl": "https://www.instagram.com/",
      "count": 6,
      "layout": "grid",
      "scrollEffect": "zoomIn",
      "posts": [
        {
          "image": "/uploads/products/yg3.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        },
        {
          "image": "/uploads/products/rg5.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        },
        {
          "image": "/uploads/products/leon-axis-earring-pave-yellow-gold-hero-18k.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        },
        {
          "image": "/uploads/products/eon-necklace-rose-gold-finish-3.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        },
        {
          "image": "/uploads/products/gs3.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        },
        {
          "image": "/uploads/products/chatgpt-image-aug-6-2026-at-12-29-32-pm.webp",
          "link": "https://www.instagram.com/",
          "caption": ""
        }
      ],
      "background": "#EEF3EC"
    },
    {
      "id": "newsletter",
      "type": "newsletter",
      "visible": true,
      "title": "Subscribe to our Newsletter",
      "text": "Be the first to discover new creations, private previews and stories from the house of LEON.",
      "buttonLabel": "Subscribe",
      "image": "",
      "eyebrow": "",
      "layout": "split",
      "mobileImage": "",
      "accentImage": "/uploads/effects/leon-cub-sitting.webp",
      "accentSide": "left"
    }
  ],
  "footer": {
    "columns": [
      {
        "title": "Customer Care",
        "links": [
          {
            "label": "Contact Us",
            "link": "/contact"
          },
          {
            "label": "FAQs",
            "link": "/faqs"
          }
        ]
      },
      {
        "title": "Important Links",
        "links": [
          {
            "label": "About Us",
            "link": "/about"
          },
          {
            "label": "Our Products",
            "link": "/shop"
          },
          {
            "label": "Delivery & Timeline",
            "link": "#delivery-timeline"
          }
        ]
      },
      {
        "title": "Quick Links",
        "links": [
          {
            "label": "Privacy Policy",
            "link": "/privacy-policy"
          },
          {
            "label": "Terms & Conditions",
            "link": "/terms"
          },
          {
            "label": "Return & Refund Policy",
            "link": "/refund-policy"
          },
          {
            "label": "Shipping & Delivery Policy",
            "link": "/shipping-policy"
          }
        ]
      }
    ],
    "social": [
      {
        "platform": "facebook",
        "label": "Facebook",
        "url": "https://www.facebook.com/",
        "enabled": true
      },
      {
        "platform": "instagram",
        "label": "Instagram",
        "url": "https://www.instagram.com/leonrare.co",
        "enabled": true
      },
      {
        "platform": "youtube",
        "label": "YouTube",
        "url": "https://www.youtube.com/",
        "enabled": true
      }
    ],
    "copyright": "Copyright © 2026 LEON. All rights reserved",
    "legal": "LEON is a sole proprietorship"
  }
};

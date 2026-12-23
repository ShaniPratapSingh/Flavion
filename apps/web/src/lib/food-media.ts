const CUISINE_MEDIA: Record<
  string,
  { image: string; accent: string; softBg: string; emoji: string; tagline: string }
> = {
  'South Indian': {
    image:
      'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=900&q=75',
    accent: '#b45309',
    softBg: '#fef3c7',
    emoji: '🥞',
    tagline: 'Crisp dosas, idlis & coastal filter coffee classics',
  },
  Chinese: {
    image:
      'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=75',
    accent: '#b91c1c',
    softBg: '#fee2e2',
    emoji: '🍜',
    tagline: 'Wok-tossed noodles, chilli paneer & spicy rice bowls',
  },
  Biryani: {
    image:
      'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=75',
    accent: '#c2410c',
    softBg: '#ffedd5',
    emoji: '🍚',
    tagline: 'Fragrant saffron dum biryanis sealed to order',
  },
  'Street Food': {
    image:
      'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=75',
    accent: '#d97706',
    softBg: '#fef3c7',
    emoji: '🥙',
    tagline: 'Tangy chaat, vada pav, pav bhaji & evening favourites',
  },
  Healthy: {
    image:
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=75',
    accent: '#15803d',
    softBg: '#dcfce7',
    emoji: '🥗',
    tagline: 'Protein bowls, sprouts chaat & nourishing millet plates',
  },
  Desserts: {
    image:
      'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=75',
    accent: '#9d174d',
    softBg: '#fce7f3',
    emoji: '🍮',
    tagline: 'Warm gulab jamun, brownies, rasmalai & sweet treats',
  },
  'North Indian': {
    image:
      'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=75',
    accent: '#ea580c',
    softBg: '#ffedd5',
    emoji: '🍛',
    tagline: 'Rich curries, tandoori breads & slow-simmered dal makhani',
  },
  Seafood: {
    image:
      'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=75',
    accent: '#0369a1',
    softBg: '#e0f2fe',
    emoji: '🦐',
    tagline: 'Coastal prawn curry, masala crab & crisp fish fry',
  },
};

export function getCuisineMedia(cuisine: string) {
  return (
    CUISINE_MEDIA[cuisine] ?? {
      image:
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=75',
      accent: '#f25c2a',
      softBg: '#fff0ea',
      emoji: '🍽️',
      tagline: 'Freshly prepared local favourites',
    }
  );
}

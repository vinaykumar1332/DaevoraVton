// What makes a good input photo, per kind of upload slot. Shown under each slot so people get it right first time.
// kind is picked from the workflow field key (see tipsFor).

const TIPS = {
  person: {
    title: 'Best model photos',
    good: ['Front-facing, whole body or waist-up', 'Even light, sharp focus', 'One person, arms away from the body'],
    avoid: ['Group shots or crowded scenes', 'Heavy shadows or blur', 'Hands or bags covering the outfit'],
  },
  garment: {
    title: 'Best garment photos',
    good: ['One garment, flat-lay, hanger or worn', 'Plain, light background', 'Whole garment in frame, no wrinkles'],
    avoid: ['Several items in one photo', 'Busy patterned backgrounds', 'Cropped sleeves or hems'],
  },
  reference: {
    title: 'Best reference photos',
    good: ['Clear view of the look or pose you want', 'Good light, sharp focus'],
    avoid: ['Tiny or distant subjects', 'Heavy filters'],
  },
  image: {
    title: 'Best photos',
    good: ['Sharp, well-lit image', 'At least 512 px on the short side'],
    avoid: ['Screenshots with UI or text', 'Heavy compression'],
  },
};

const KIND_BY_KEY = { model: 'person', source: 'person', garment: 'garment', target: 'reference', bg_ref: 'reference' };

export const tipKind = (fieldKey) => KIND_BY_KEY[fieldKey] ?? 'image';
export const tipsFor = (fieldKey) => TIPS[tipKind(fieldKey)];

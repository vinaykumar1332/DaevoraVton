// What Daevora can do, shown when the user asks "what can you do?" (chat action "help").
// Kept in code, not written by the model, so the list always matches the real features.
// `example` is put in the composer when the user taps "Try"; `needs` tells them what photos to add.

export const CAPABILITIES = [
  { id: 'tryon', icon: 'Shirt', title: 'Virtual try-on', text: 'Dress your model in any garment, keeping face, pose and background.', needs: 'Model photo + garment photo', example: 'Put this garment on my model' },
  { id: 'catalog-photo', icon: 'Camera', title: 'Catalogue photo', text: 'A clean studio product shot on a plain backdrop, ready for your store.', needs: 'Garment or outfit photo', example: 'Make a clean catalogue photo of this for my store' },
  { id: 'product-angles', icon: 'RotateCw', title: 'Product angles', text: 'Generate front, side, back or 3/4 views from a single product photo.', needs: 'Product photo (bag, shoes, garment…)', example: 'Generate this product in different angles on a studio background' },
  { id: 'listing', icon: 'FileText', title: 'Catalogue listing', text: 'Title, descriptions, attributes, SEO meta and tags from a product photo.', needs: 'Product photo (bag, shoes, clothing…)', example: 'Write a catalogue listing with SEO tags for this product' },
  { id: 'background', icon: 'Image', title: 'Change background', text: 'Put the look in a new setting, or match a backdrop photo.', needs: 'Model photo (+ backdrop photo)', example: 'Change the background to a beach at sunset' },
  { id: 'swap', icon: 'Repeat', title: 'Model & outfit swap', text: 'Move an outfit onto another person, or swap the model.', needs: 'Two photos', example: 'Put this outfit on the person in the second photo' },
  { id: 'accessories', icon: 'Footprints', title: 'Shoes & accessories', text: 'Add shoes, bags, watches or jewellery to a look.', needs: 'Look + accessory photo', example: 'Add these shoes to the look' },
  { id: 'pose', icon: 'PersonStanding', title: 'Pose & view', text: 'Turn the model, change the pose, or show the back view.', needs: 'A look or model photo', example: 'Show the back view of this look' },
  { id: 'upscale', icon: 'ZoomIn', title: 'Upscale to 4K', text: 'Sharper, larger image with nothing else changed.', needs: 'Any image', example: 'Upscale this to 4K' },
  { id: 'cutout', icon: 'Scissors', title: 'Remove background', text: 'Transparent cut-out of the person or product.', needs: 'Any image', example: 'Remove the background' },
  { id: 'advice', icon: 'Sparkles', title: 'Styling advice', text: 'What to pair, which colours work, what to wear for an occasion.', needs: 'Just ask', example: 'What goes well with a navy linen shirt?' },
];

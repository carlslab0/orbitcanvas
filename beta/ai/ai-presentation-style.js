// The author's choice controls delivery. Keep the model's color palette
// independent so a theme change does not also change the camera path.
export function stylePrompt(style,still) {
  if (style === 'zoom') return 'Use a map with distinct topics and short chapter names. Orbit builds the interactive agenda.' +
    (still ? '' : ' Zoom out between topics and move smoothly within each topic.');
  if (style === 'slides') return 'Use a linear row of full-screen slides with one clear idea per slide. Start with the title slide, skip the agenda and use cuts between slides.';
  return '';
}

export function styleDesign(style, plan = {}) {
  const theme = plan.theme || 'Studio';
  const still = plan.still;
  if (style === 'zoom') return {arrangement:plan.arrangement === 'radial' ? 'radial' : 'map', motion:still ? 'None' : 'Cinematic', theme};
  if (style === 'slides') return {arrangement:'row', motion:still ? 'None' : 'Subtle', theme};
  return {arrangement:plan.arrangement || 'map', motion:still ? 'None' : plan.motion ?? 'Subtle', theme};
}

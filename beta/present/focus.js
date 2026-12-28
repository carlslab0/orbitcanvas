// Embedded in exported HTML as well as the editor. A frame can be current
// while a close-up puts most of its links and player controls off screen.
export function setupStageFocus(stage) {
  const viewport = stage.querySelector('.viewport');
  const world = viewport.querySelector('.world');
  const visible = new IntersectionObserver(entries => {
    for (const { target, intersectionRect } of entries) {
      if (!world.contains(target)) continue;
      const onScreen = intersectionRect.width > 0 && intersectionRect.height > 0;
      if (!onScreen && target === document.activeElement) target.blur();
      // The animation timeline owns inert on frame items. Native players
      // have their own focusable controls within a shadow tree.
      if (target.matches('audio,video')) target.inert = !onScreen;
      else target.tabIndex = onScreen ? 0 : -1;
    }
  }, { root: viewport, threshold: [0, 0.000001] });

  function watch() {
    visible.disconnect();
    for (const target of world.querySelectorAll('[role="link"], .frame-jump, audio, video')) {
      visible.observe(target);
    }
  }
  // Each new presentation or audience snapshot replaces the world's children.
  // IntersectionObserver tracks camera moves, zoom, clipping and resizes.
  new MutationObserver(watch).observe(world, { childList: true });
  watch();
}

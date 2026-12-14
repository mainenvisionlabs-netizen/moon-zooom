(function () {
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!fine.matches || reduce.matches) return;

  var orb = document.querySelector(".orb");
  if (!orb) return;

  var x = 0;
  var y = 0;
  var cx = 0;
  var cy = 0;
  var alive = false;
  var pending = false;

  function frame() {
    pending = false;
    cx += (x - cx) * 0.35;
    cy += (y - cy) * 0.35;
    var moving = Math.abs(x - cx) > 0.1 || Math.abs(y - cy) > 0.1;
    if (!moving) {
      cx = x;
      cy = y;
    }
    orb.style.left = cx + "px";
    orb.style.top = cy + "px";
    if (moving) scheduleFrame();
  }

  function scheduleFrame() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(frame);
  }

  window.addEventListener("pointermove", function (e) {
    x = e.clientX;
    y = e.clientY;
    if (!alive) {
      alive = true;
      cx = x;
      cy = y;
      document.documentElement.classList.add("has-cursor");
      orb.hidden = false;
    }
    scheduleFrame();
  }, { passive: true });

  document.addEventListener("pointerover", function (e) {
    var node = e.target && e.target.closest ? e.target : null;
    if (!node || !node.closest) return;
    var star = node.closest(".star");
    var hot = node.closest("a, button");
    orb.classList.toggle("secret", !!star);
    orb.classList.toggle("hot", !!hot && !star);
  });

  document.documentElement.addEventListener("pointerleave", function () {
    orb.classList.add("off");
  });
  document.documentElement.addEventListener("pointerenter", function () {
    orb.classList.remove("off");
  });
})();

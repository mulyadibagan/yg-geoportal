// Bookmarks for the retired editor must never create or change historical questions.
(function () {
  'use strict';
  const id = new URLSearchParams(location.search).get('session');
  const d1 = window.YGLiveD1;
  if (!id) return location.replace('training-d1.html');
  if (d1 && (d1.isHistory(id) || d1.isNative(id) || d1.isSimulation(id))) {
    return location.replace('prepost-live-session.html?session=' + encodeURIComponent(id));
  }
  location.replace('capacity-sessions.html');
})();

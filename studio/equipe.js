'use strict';

// Les écritures passent par la régie ouverte en mode studio.
if (window.parent === window) {
  location.replace('../?vue=convocations');
} else {
  window.StudioTeam = window.parent.StudioTeam;
}

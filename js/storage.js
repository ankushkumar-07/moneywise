/*
 * MoneyWise storage: keeps everything in the browser's localStorage.
 * If storage is blocked (some private modes) the app keeps working from memory
 * and shows a warning, so nothing crashes.
 */
(function (root) {
  'use strict';

  var KEY = 'moneywise.v1';
  var BACKUP_KEY = 'moneywise.v1.unreadable';
  var memory = null;

  function storageWorks() {
    try {
      var probe = '__moneywise_probe__';
      root.localStorage.setItem(probe, '1');
      root.localStorage.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  var api = {
    key: KEY,
    usable: storageWorks(),

    // Returns the parsed saved object, or null if nothing (or nothing readable) is saved.
    load: function () {
      if (!api.usable) return memory;
      var text = null;
      try {
        text = root.localStorage.getItem(KEY);
        if (!text) return null;
        return JSON.parse(text);
      } catch (e) {
        // Unreadable data: keep a copy instead of silently overwriting it.
        try { if (text) root.localStorage.setItem(BACKUP_KEY, text); } catch (e2) { /* ignore */ }
        return null;
      }
    },

    // Returns true if the data reached localStorage.
    save: function (state) {
      memory = JSON.parse(JSON.stringify(state));
      if (!api.usable) return false;
      try {
        root.localStorage.setItem(KEY, JSON.stringify(state));
        return true;
      } catch (e) {
        api.usable = false;
        return false;
      }
    },

    clear: function () {
      memory = null;
      if (!api.usable) return;
      try { root.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    },

    // Calls back when another tab changes the saved data.
    onExternalChange: function (callback) {
      root.addEventListener('storage', function (e) {
        if (e.key === KEY || e.key === null) callback();
      });
    }
  };

  root.MWStorage = api;
})(window);

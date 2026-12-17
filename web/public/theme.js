// Set the theme before first paint so there is no flash of the wrong
      // one. A saved choice wins; otherwise the device preference decides.
      (function () {
        var theme = null;
        try {
          theme = window.localStorage.getItem("caparra-theme");
        } catch (e) {}
        if (theme !== "light" && theme !== "dark") {
          theme =
            window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
              ? "dark"
              : "light";
        }
        var root = document.documentElement;
        root.setAttribute("data-theme", theme);
        root.style.colorScheme = theme;
        root.style.backgroundColor = theme === "dark" ? "#080a10" : "#faf6ee";
        var meta = document.getElementById("theme-color");
        if (meta) meta.setAttribute("content", theme === "dark" ? "#080a10" : "#faf6ee");
      })();

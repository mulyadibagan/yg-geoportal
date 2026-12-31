(function () {
  "use strict";
  var returnTo = location.pathname.split("/").pop() + location.search;
  function login() {
    location.replace("staff-login.html?return=" + encodeURIComponent(returnTo));
  }
  var session = window.YG_AUTH && window.YG_AUTH.readStoredSession();
  if (!session || !session.token || !window.YG_STAFF_DATA) {
    login();
    return;
  }
  window.YG_STAFF_DATA.fetch("data/rdtr-bagansiapiapi-analysis.json", { cache: "no-store" })
    .then(function (response) {
      if (response.status === 401 || response.status === 403) {
        login();
        throw new Error("login_required");
      }
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    })
    .then(function (analysis) {
      if (!analysis || analysis.metadata?.access !== "staff_only") throw new Error("invalid_analysis");
      window.YG_RDTR_BOOTSTRAP = { analysis: analysis, session: session };
      document.documentElement.style.visibility = "visible";
      document.dispatchEvent(new CustomEvent("yg:rdtr-authorized"));
    })
    .catch(function (error) {
      if (error?.message === "login_required") return;
      if (error?.message === "Sesi staf tidak valid. Silakan login kembali.") return login();
      function showError() {
        document.body.replaceChildren();
        var notice = document.createElement("p");
        notice.textContent = "Verifikasi akses belum selesai karena data RDTR gagal dimuat. Silakan coba lagi.";
        var retry = document.createElement("button");
        retry.textContent = "Coba lagi";
        retry.onclick = function () { location.reload(); };
        document.body.append(notice, retry);
        document.documentElement.style.visibility = "visible";
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showError, { once: true });
      else showError();
    });
})();

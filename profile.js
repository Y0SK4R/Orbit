document.getElementById("disconnect").onclick = () => orbit.disconnect();
const cloud = document.getElementById("cloudStats");
const cloudStatus = document.getElementById("saved");
const openButton = document.getElementById("update");
openButton.onclick = () => orbit.openProfile();
function showCloud({ values, status, at }) {
  document.getElementById("disconnect").hidden = status === "Local mode";
  cloudStatus.textContent = values
    ? "Synced " + new Date(at).toLocaleString() + " · every 5 min"
    : status;
  openButton.textContent = values ? "Open profile" : "Connect profile";
  document.getElementById("helpSync").hidden = !!values;
  cloud.replaceChildren();
  [
    "Lifetime tokens",
    "Peak tokens",
    "Longest task",
    "Longest streak",
    "Current streak",
  ].forEach((label, i) => {
    const div = document.createElement("div"),
      b = document.createElement("b");
    b.textContent = values?.[i] || "—";
    div.append(b, label);
    cloud.append(div);
  });
}
showCloud({ status: "Local mode" });
orbit.profile(showCloud);

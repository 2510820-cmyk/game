import { sedanConfig } from "../vehicles/SedanConfig";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";

export class Dashboard {
  private readonly panel = document.getElementById("dashboard")!;
  private readonly speed = document.getElementById("dash-speed")!;
  private readonly gear = document.getElementById("dash-gear")!;
  private readonly rpm = document.getElementById("dash-rpm")!;
  private readonly bar = document.getElementById("rpm-fill")!;
  visible(show: boolean) { this.panel.ariaHidden = String(!show); }
  update(t:VehicleTelemetry) {
    if (this.panel.ariaHidden === "true") return;
    const speed = String(t.kmh), rpm = Math.round(t.rpm) + " RPM";
    if (this.speed.textContent !== speed) this.speed.textContent = speed;
    if (this.gear.textContent !== t.gear) this.gear.textContent = t.gear;
    if (this.rpm.textContent !== rpm) {
      this.rpm.textContent = rpm;
      this.bar.style.transform = "scaleX("+Math.min(1,t.rpm/sedanConfig.redlineRpm)+")";
      this.bar.dataset.high = String(t.rpm > sedanConfig.redlineRpm*.82);
    }
  }
}

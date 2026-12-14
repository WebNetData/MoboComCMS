import { useState } from "react";
import type { PaySettlementCenter } from "@/modules/billing/domain/pay-settlement-center";
import type { PayRailId } from "@/modules/billing/domain/pay";
import { api, json } from "../client";
import { Field } from "../shared";
import s from "../Pay.module.css";
import c from "./SettlementCenter.module.css";
import w from "./Withdrawal.module.css";

export default function SavedDestinations({
  center,
  loadCenter,
  setCenterError,
  rail,
  routeEnabled,
}: {
  center: PaySettlementCenter;
  loadCenter: () => Promise<void>;
  setCenterError: (message: string) => void;
  rail: PayRailId;
  routeEnabled: boolean;
}) {
  const [profileLabel, setProfileLabel] = useState("");
  const [profileDestination, setProfileDestination] = useState("");
  const [centerBusy, setCenterBusy] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  return (
    <details className={w.saved}>
      <summary>مدیریت مقصدهای ذخیره‌شده</summary>
      <p>نشانی و شبکهٔ مقصد ذخیره‌شده ثابت می‌ماند. برای تغییر آن‌ها مقصد جدید بسازید.</p>
      {!routeEnabled && <p>ابتدا در فرم برداشت یک مسیر فعال انتخاب کنید.</p>}
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (!routeEnabled || centerBusy) return;
          setCenterBusy(true);
          void api(
            "/api/pay/settlement-destinations",
            json("POST", { label: profileLabel, railId: rail, destination: profileDestination }),
          )
            .then(() => {
              setProfileLabel("");
              setProfileDestination("");
              return loadCenter();
            })
            .catch((e) => setCenterError(e instanceof Error ? e.message : "ثبت مقصد ناموفق بود"))
            .finally(() => setCenterBusy(false));
        }}
      >
        <Field label="نام مقصد">
          <input required value={profileLabel} onChange={(e) => setProfileLabel(e.target.value)} />
        </Field>
        <Field label={`نشانی مقصد برای ${rail}`}>
          <input
            required
            dir="ltr"
            value={profileDestination}
            onChange={(e) => setProfileDestination(e.target.value)}
          />
        </Field>
        <div>
          <button className={s.secondary} disabled={centerBusy || !routeEnabled} type="submit">
            ذخیره مقصد
          </button>
        </div>
      </form>
      {center.destinations.map((d) => (
        <div className={c.destination} key={d.id}>
          <div>
            <strong>{d.label}</strong>
            <p>
              <bdi>
                {d.asset} · {d.network} · {d.destination}
              </bdi>
            </p>
          </div>
          <button
            type="button"
            className={s.secondary}
            disabled={centerBusy}
            onClick={() => {
              setCenterBusy(true);
              void api(
                "/api/pay/settlement-destinations",
                json("PATCH", { id: d.id, version: d.version, active: !d.active }),
              )
                .then(loadCenter)
                .catch((e) => setCenterError(e instanceof Error ? e.message : "تغییر مقصد ناموفق بود"))
                .finally(() => setCenterBusy(false));
            }}
          >
            {d.active ? "غیرفعال کردن" : "فعال کردن"}
          </button>
        </div>
      ))}{" "}
      {center.destinations.length > 0 && (
        <div className={w.rename}>
          <h3>تغییر نام مقصدها</h3>
          {center.destinations.map((d) => (
            <form
              className={c.destination}
              key={d.id}
              onSubmit={(e) => {
                e.preventDefault();
                setCenterBusy(true);
                setCenterError("");
                void api(
                  "/api/pay/settlement-destinations",
                  json("PATCH", { id: d.id, version: d.version, label: names[d.id] ?? d.label }),
                )
                  .then(loadCenter)
                  .catch((e) => setCenterError(e instanceof Error ? e.message : "تغییر نام ناموفق بود"))
                  .finally(() => setCenterBusy(false));
              }}
            >
              <Field label={`نام مقصد ${d.label}`}>
                <input
                  required
                  maxLength={80}
                  value={names[d.id] ?? d.label}
                  onChange={(e) => setNames({ ...names, [d.id]: e.target.value })}
                />
              </Field>
              <button
                type="submit"
                className={s.secondary}
                disabled={centerBusy || !(names[d.id] ?? d.label).trim() || (names[d.id] ?? d.label) === d.label}
              >
                ذخیره نام
              </button>
            </form>
          ))}
        </div>
      )}
    </details>
  );
}

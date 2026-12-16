import { Modal } from "./Modal";
import { LANGS, useI18n, type Lang } from "../lib/i18n";

interface SettingsProps {
  dark: boolean;
  setDark: (v: boolean) => void;
  muted: boolean;
  setMuted: (v: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  saveAvailable: boolean;
  language: Lang;
  setLanguage: (l: Lang) => void;
  onOpenDemo: () => void;
  onClose: () => void;
}

const paths = {
  moon: "M20 14a9 9 0 0 1-10-11 9 9 0 1 0 10 11Z",
  sound: "M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14",
  motion: "M2 8h5M1 12h4M3 16h4M22 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
  language: "M2 5h12M8 2v3m4 0c-1 6-5 10-10 12M5 9q2 4 6 6m1 6 5-12 5 12m-8-4h6",
  demo: "M6 4h12q4 0 4 4v8q0 4-4 4H6q-4 0-4-4V8q0-4 4-4ZM10 9v6l5-3Z",
};

function SettingLabel({ icon, label }: { icon: keyof typeof paths; label: string }) {
  return <span className="setting-title">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[icon]} /></svg>
    {label}
  </span>;
}

function Toggle({
  icon,
  on,
  label,
  onChange,
}: {
  icon: keyof typeof paths;
  on: boolean;
  label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="setting-row setting-toggle"
      onClick={() => onChange(!on)}
    >
      <SettingLabel icon={icon} label={label} />
      <span className="switch" aria-hidden><span className="switch-knob" /></span>
    </button>
  );
}

export function Settings({ dark, setDark, muted, setMuted, reduceMotion, setReduceMotion, saveAvailable, language, setLanguage, onOpenDemo, onClose }: SettingsProps) {
  const { t } = useI18n();
  return (
    <Modal title={t("设置")} onClose={onClose}>
      <div className="settings">
        <Toggle icon="moon" on={dark} label={t("深色模式")} onChange={setDark} />
        <Toggle icon="sound" on={!muted} label={t("操作音效")} onChange={(v) => setMuted(!v)} />
        <Toggle icon="motion" on={reduceMotion} label={t("减少动效")} onChange={setReduceMotion} />
        <div className="setting-row setting-lang">
          <SettingLabel icon="language" label={t("语言")} />
          <div className="modeswitch langswitch" role="group" aria-label={t("界面语言")}>
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={language === l.id}
                onClick={() => setLanguage(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <a
          className="setting-row setting-link"
          href="./demo/dirilend-demo.mp4"
          onClick={(e) => {
            e.preventDefault();
            onOpenDemo();
          }}
        >
          <SettingLabel icon="demo" label={t("实机演示")} />
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </a>
        {!saveAvailable && (
          <p role="alert" className="settings-note is-error">{t("无法保存进度，刷新后将重新开始。")}</p>
        )}
      </div>
    </Modal>
  );
}

export function DemoModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal title={t("实机演示")} onClose={onClose} className="modal-demo">
      <video
        className="demo-video"
        src="./demo/dirilend-demo.mp4"
        poster="./demo/dirilend-demo-cover.jpg"
        controls
        autoPlay
        playsInline
        preload="metadata"
      />
    </Modal>
  );
}

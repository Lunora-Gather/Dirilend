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

function Toggle({
  on,
  label,
  onChange,
}: {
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
      className="switch"
      onClick={() => onChange(!on)}
    >
      <span className="switch-knob" aria-hidden />
    </button>
  );
}

export function Settings({ dark, setDark, muted, setMuted, reduceMotion, setReduceMotion, saveAvailable, language, setLanguage, onOpenDemo, onClose }: SettingsProps) {
  const { t } = useI18n();
  return (
    <Modal title={t("设置")} onClose={onClose}>
      <div className="settings">
        <div className="setting-row">
          <span className="setting-copy">
            <span className="setting-title">{t("深色模式")}</span>
          </span>
          <Toggle on={dark} label={t("深色模式")} onChange={setDark} />
        </div>
        <div className="setting-row">
          <span className="setting-copy">
            <span className="setting-title">{t("操作音效")}</span>
          </span>
          <Toggle on={!muted} label={t("操作音效")} onChange={(v) => setMuted(!v)} />
        </div>
        <div className="setting-row">
          <span className="setting-copy">
            <span className="setting-title">{t("减少动效")}</span>
          </span>
          <Toggle on={reduceMotion} label={t("减少动效")} onChange={setReduceMotion} />
        </div>
        <div className="setting-row setting-lang">
          <span className="setting-copy">
            <span className="setting-title">{t("语言")}</span>
          </span>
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
          <span className="setting-copy">
            <span className="setting-title">{t("实机演示")}</span>
          </span>
          <span aria-hidden>▶</span>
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

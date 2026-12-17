import { useEffect, useState } from "react";
import { isNative } from "@/lib/native";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallButton() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const inFrame = window.self !== window.top;
    setInstalled(standalone || inFrame || isNative());
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onDone = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onDone);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onDone);
    };
  }, []);

  if (installed || (!evt && !ios)) return null;

  const onClick = async () => {
    if (evt) {
      await evt.prompt();
      const { outcome } = await evt.userChoice;
      if (outcome === "accepted") setInstalled(true);
      setEvt(null);
    } else setShowHelp(true);
  };

  return (
    <div className="mx-5 mt-4 rounded-3xl border-2 border-primary bg-card p-4">
      <button onClick={onClick} className="min-h-16 w-full rounded-2xl bg-primary px-4 text-2xl font-extrabold text-primary-foreground">
        📲 ثبّت التطبيق على الموبايل
      </button>
      {showHelp && (
        <p className="mt-3 text-xl leading-relaxed">
          اضغط على زر المشاركة <span aria-hidden>⬆️</span> أسفل الشاشة، ثم اختر «إضافة إلى الشاشة الرئيسية».
        </p>
      )}
    </div>
  );
}

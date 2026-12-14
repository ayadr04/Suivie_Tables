import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Logo officiel. Les fichiers .asset.json de Lovable pointent vers l'hébergement Lovable
 * (/__l5e/assets-v1/...), qui n'existe pas en local. En local, le logo est lu dans
 * public/brand/ (restauai-logo.png, restauai-logo-dark.png, restauai-logo-mark.png) ;
 * si ces fichiers manquent, un logo texte est affiché.
 */
const SRC = {
  light: "/brand/restauai-logo.png",
  dark: "/brand/restauai-logo-dark.png",
  mark: "/brand/restauai-logo-mark.png",
};

function TextLogo({ className, onDark }: { className?: string | undefined; onDark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight", className, "w-auto")}>
      <TextMark />
      <span className={onDark ? "text-white" : "text-foreground"}>
        Restau<span className="text-primary">AI</span>
      </span>
    </span>
  );
}

function TextMark({ className }: { className?: string | undefined }) {
  return (
    <span className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground", className)}>R</span>
  );
}

function Img({ src, className, fallback }: { src: string; className?: string | undefined; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // L'erreur de chargement peut survenir avant l'hydratation (rendu serveur) : on la vérifie ici.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return <>{fallback}</>;
  return <img ref={ref} src={src} alt="RestauAI" className={className} onError={() => setFailed(true)} />;
}

export function Logo({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  if (onDark) return <Img src={SRC.dark} className={cn("h-8 w-auto", className)} fallback={<TextLogo onDark />} />;
  return (
    <>
      <span className="dark:hidden"><Img src={SRC.light} className={cn("h-8 w-auto", className)} fallback={<TextLogo />} /></span>
      <span className="hidden dark:inline"><Img src={SRC.dark} className={cn("h-8 w-auto", className)} fallback={<TextLogo onDark />} /></span>
    </>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return <Img src={SRC.mark} className={cn("h-8 w-8", className)} fallback={<TextMark className={className} />} />;
}

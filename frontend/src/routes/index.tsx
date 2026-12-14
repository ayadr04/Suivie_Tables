import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Activity, ArrowRight, Boxes, Brain, Clock, Eye, Film, Gauge, LayoutDashboard, Moon, ScanLine, Sun, UserCheck, Waypoints } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { DetectFrame, Eyebrow } from "@/components/brand/DetectFrame";
import { HeroScene } from "@/components/viz/HeroScene";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/use-theme";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RestauAI — Suivi intelligent de l'occupation des tables" },
      { name: "description", content: "RestauAI analyse vos vidéos de salle par Computer Vision pour suivre l'occupation de chaque table : libre, occupée ou incertaine." },
      { property: "og:title", content: "RestauAI — Une vision intelligente de chaque table" },
      { property: "og:description", content: "Computer Vision et Deep Learning pour suivre l'occupation des tables de votre restaurant à partir de vidéos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const PIPELINE = [
  { icon: Film, t: "Vidéo", d: "Import d'une vidéo préenregistrée de la salle." },
  { icon: ScanLine, t: "Détection YOLO", d: "Localisation de chaque personne image par image." },
  { icon: Activity, t: "Estimation de pose", d: "Analyse des postures : assis, debout, en passage." },
  { icon: Waypoints, t: "Analyse spatio-temporelle", d: "Croisement avec les zones des tables et lissage dans le temps." },
  { icon: Brain, t: "Décision", d: "Libre, occupée ou incertaine, avec un score de confiance." },
  { icon: LayoutDashboard, t: "Dashboard", d: "Plan, statistiques, historique et corrections." },
];

const BENEFITS = [
  { icon: Eye, t: "Suivi automatique des tables", d: "Chaque zone de table reçoit un état clair, sans saisie manuelle." },
  { icon: Gauge, t: "Analyse de l'occupation", d: "Taux, durées et évolution sur toute la vidéo analysée." },
  { icon: Boxes, t: "Situations incertaines gérées", d: "Le système signale ses doutes au lieu de deviner." },
  { icon: UserCheck, t: "Supervision humaine", d: "Corrigez une décision en un clic : elle est historisée." },
  { icon: Clock, t: "Aide à la décision", d: "Repérez les heures de pointe et les tables sous-utilisées." },
];

function Landing() {
  const { dark, toggle } = useTheme();
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Link to="/"><Logo className="h-11" /></Link>
          <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#pipeline" className="hover:text-foreground">Pipeline</a>
            <a href="#avantages" className="hover:text-foreground">Avantages</a>
            <Link to="/app/carte" className="hover:text-foreground">Smart Map</Link>
            <Link to="/app/studio" className="hover:text-foreground">Vision Studio</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Changer de thème">{dark ? <Sun /> : <Moon />}</Button>
            <Button asChild size="sm"><Link to="/app">Ouvrir le dashboard</Link></Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 lg:grid-cols-[1.05fr_1fr] lg:py-24">
          <motion.div initial={{ y: 14 }} animate={{ y: 0 }} transition={{ duration: 0.6 }}>
            <Eyebrow>Computer Vision · Restauration</Eyebrow>
            <h1 className="mt-5 text-5xl font-bold leading-[1.02] text-foreground md:text-6xl lg:text-7xl">
              Une vision <span className="relative inline-block px-2 text-primary"><DetectFrame />intelligente</span> de chaque table.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Transformez vos vidéos en informations exploitables grâce à l'intelligence artificielle et au suivi intelligent de l'occupation de votre restaurant.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/app/studio">Lancer une analyse <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#pipeline">Découvrir RestauAI</a></Button>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t pt-6">
              {[["YOLO", "détection"], ["Pose", "postures"], ["HITL", "corrections"]].map(([a, b]) => (
                <div key={a}><dt className="font-display text-xl font-bold">{a}</dt><dd className="text-xs text-muted-foreground">{b}</dd></div>
              ))}
            </dl>
          </motion.div>
          <motion.div initial={{ scale: 0.97 }} animate={{ scale: 1 }} transition={{ duration: 0.7, delay: 0.1 }}>
            <HeroScene />
          </motion.div>
        </div>
      </section>

      <section id="pipeline" className="bg-night py-24 text-night-foreground">
        <div className="mx-auto max-w-7xl px-5">
          <Eyebrow>Pipeline intelligent</Eyebrow>
          <h2 className="mt-4 max-w-2xl text-4xl font-bold">De la vidéo brute à une décision fiable, en six étapes.</h2>
          <ol className="mt-14 grid gap-px overflow-hidden rounded-xl border border-sidebar-border bg-sidebar-border sm:grid-cols-2 lg:grid-cols-6">
            {PIPELINE.map((p, i) => (
              <motion.li key={p.t} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="group relative bg-night p-6">
                <div className="font-mono text-xs text-primary">0{i + 1}</div>
                <div className="relative mt-6 flex h-14 w-14 items-center justify-center">
                  <DetectFrame className="transition-transform duration-500 group-hover:scale-110" />
                  <p.icon className="h-6 w-6 text-night-foreground" />
                </div>
                <h3 className="mt-6 text-base font-semibold">{p.t}</h3>
                <p className="mt-2 text-sm text-night-foreground/60">{p.d}</p>
                {i < PIPELINE.length - 1 && <ArrowRight className="absolute right-3 top-6 hidden h-4 w-4 text-primary lg:block" />}
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      <section id="avantages" className="py-24">
        <div className="mx-auto max-w-7xl px-5">
          <Eyebrow>Avantages</Eyebrow>
          <h2 className="mt-4 max-w-2xl text-4xl font-bold">Pas une application de réservation. Un regard analytique sur votre salle.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {BENEFITS.map((b) => (
              <div key={b.t} className="rounded-lg border bg-card p-6 transition-colors hover:border-primary/50">
                <b.icon className="h-5 w-5 text-primary" />
                <h3 className="mt-5 font-semibold">{b.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{b.d}</p>
              </div>
            ))}
          </div>
          <div className="relative mt-16 flex flex-col items-start justify-between gap-6 rounded-xl border bg-secondary p-10 md:flex-row md:items-center">
            <div>
              <h3 className="text-2xl font-bold">Analysez votre première vidéo.</h3>
              <p className="mt-2 text-muted-foreground">Le prototype traite des vidéos préenregistrées — aucune surveillance en direct.</p>
            </div>
            <Button asChild size="lg"><Link to="/app/studio">Ouvrir AI Vision Studio <ArrowRight /></Link></Button>
          </div>
        </div>
      </section>
      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 text-sm text-muted-foreground">
          <Logo className="h-9" />
          <span>© 2026 RestauAI — Intelligent Restaurant Monitoring</span>
        </div>
      </footer>
    </div>
  );
}

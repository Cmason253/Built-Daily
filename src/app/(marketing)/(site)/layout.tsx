import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grain min-h-dvh overflow-x-clip">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-8 md:px-8 md:pt-14">{children}</main>
      <SiteFooter />
    </div>
  );
}

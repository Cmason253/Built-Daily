import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";

export default function EnrollLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grain min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-6 md:px-8">{children}</main>
      <SiteFooter />
    </div>
  );
}

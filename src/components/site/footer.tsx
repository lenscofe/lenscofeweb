import type { ShopSettings } from "@/api/types";

export function SiteFooter({ settings }: { settings: ShopSettings }) {
  return (
    <footer className="border-silver bg-mist text-fog border-t">
      <div className="mx-auto flex max-w-[1024px] flex-wrap justify-between gap-3 px-5 py-5 text-xs">
        <span>© {settings.shopName}. Roasted in Ethiopia.</span>
        <span className="flex gap-4">
          {settings.instagramUsername && (
            <a
              className="hover:text-graphite"
              href={`https://instagram.com/${settings.instagramUsername}`}
            >
              Instagram
            </a>
          )}
          {settings.telegramUsername && (
            <a className="hover:text-graphite" href={`https://t.me/${settings.telegramUsername}`}>
              Telegram
            </a>
          )}
          <span>Whole beans only. Never pre-ground.</span>
        </span>
      </div>
    </footer>
  );
}

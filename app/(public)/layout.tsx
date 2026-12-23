import { PublicHeader } from "@/components/public/public-header"

export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-svh flex-col">
      <PublicHeader />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

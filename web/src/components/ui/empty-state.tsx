import { ArrowRight, BookOpen, Plus, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import type { Empty as EmptyCopy } from "../../app/nav"
import { EmptyArt } from "../../design/EmptyArt"
import { MiniOrb } from "../../design/EmptyOrb"
import { isGoodNews, type MiniVariant } from "../../design/orb/mini-model"
import { stagger } from "../../lib/motion"

type Props = {
  /** The icon on the plain art, shown instead of the orb with Effects off or without WebGL. */
  icon: LucideIcon
  empty: EmptyCopy
  /** The mini orb's variant; the page's own (empty.orb) or plain by default. */
  variant?: MiniVariant
  /** Shown in the disabled button's tooltip when the page isn't built yet. */
  phase?: string
  /** Makes a button without a link work: the page handles the click. */
  onCta?: () => void
  /** Another button beside the first. */
  extra?: ReactNode
}

/**
 * Empty, kind 1: never set up (dev-plans/2026-11-21-portfolio-look §8d). The same small pattern
 * on every page: a mini orb styled for the page, one mono line, one headline, one action and one
 * command. The full orb is Home's only. What the page is for is in the tooltip and for screen
 * readers, so the screen stays short. Built on the shadcn `empty`; the orb itself is frozen
 * (design/EmptyOrb.tsx).
 */
export function EmptyState({ icon, empty, variant, phase, onCta, extra }: Readonly<Props>) {
  const { cta, secondary } = empty
  const orb = variant ?? empty.orb ?? "plain"
  const CtaIcon = cta?.icon ?? Plus
  const label = (
    <>
      <CtaIcon size={17} aria-hidden />
      {cta?.label}
      <ArrowRight size={16} aria-hidden />
    </>
  )

  return (
    <Empty
      data-ui="empty"
      data-good={isGoodNews(orb) || undefined}
      role="region"
      aria-label={empty.headline}
      title={empty.text}
      className="flex-none gap-0 px-2 pb-10 pt-6 md:p-0 md:px-2 md:pb-10 md:pt-6"
    >
      <EmptyMedia className="enter mb-0" style={stagger(1)}>
        <MiniOrb variant={orb} fallback={<EmptyArt centerIcon={icon} />} />
      </EmptyMedia>
      <EmptyHeader className="enter mt-3 max-w-none" style={stagger(2)}>
        {empty.kicker && (
          <p data-ui="empty-kicker" className="m-0">
            {empty.kicker}
          </p>
        )}
        <EmptyTitle role="heading" aria-level={2} data-ui="empty-title">
          {empty.headline}
        </EmptyTitle>
        <EmptyDescription className="sr-only">{empty.text}</EmptyDescription>
      </EmptyHeader>

      {(cta || extra || secondary || empty.command) && (
        <EmptyContent className="enter mt-6 max-w-none flex-row flex-wrap justify-center gap-3" style={stagger(3)}>
          {cta &&
            (cta.to ? (
              <Button asChild>
                <Link to={cta.to} viewTransition>
                  {label}
                </Link>
              </Button>
            ) : (
              <Button disabled={!onCta} onClick={onCta} title={onCta ? undefined : phase ? `Available in ${phase}` : "Not available yet"}>
                {label}
              </Button>
            ))}
          {extra}
          {secondary && (
            <Button asChild variant="secondary">
              <a href={secondary.href} target="_blank" rel="noreferrer noopener">
                <BookOpen size={16} aria-hidden />
                {secondary.label}
              </a>
            </Button>
          )}
          {empty.command && (
            <code data-ui="empty-command" title="The same from a terminal">
              $ {empty.command}
            </code>
          )}
        </EmptyContent>
      )}
    </Empty>
  )
}

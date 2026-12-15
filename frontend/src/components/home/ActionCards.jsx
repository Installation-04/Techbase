import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Badge, Button, Card, Icon, PriorityBadge, StatusBadge, cx, useToast } from '../ui';
import { formatInstantDate } from '../../lib/format.mjs';
import { formatShortDate, relativeDue } from '../../lib/home.mjs';
import { errorMessage } from '../../lib/errors.mjs';

const FOCUS_LINK = 'rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

// One row = a stretched link (the whole row opens the client's work orders, and is one tab stop)
// plus a real button on top of it for the direct action.
function Row({ link, main, sub, meta, action }) {
  return (
    <li className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 py-3 px-2 -mx-2 rounded-control hover:bg-surface-muted focus-within:bg-surface-muted">
      <div className="min-w-0 flex-1">
        <Link to={link} className={cx('block font-medium text-fg truncate hover:underline after:absolute after:inset-0 after:content-[""]', FOCUS_LINK)}>
          {main}
        </Link>
        <p className="text-sm text-fg-muted truncate">{sub}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">{meta}</div>
      </div>
      <div className="relative z-10 shrink-0 self-start sm:self-center">{action}</div>
    </li>
  );
}

function DueText({ days, date, closedAt }) {
  if (closedAt) {
    return <span className="inline-flex items-center gap-1 text-meta text-fg-muted"><Icon name="check" size={12} />Terminé le {formatInstantDate(closedAt)}</span>;
  }
  if (days === null || days === undefined) return <span className="text-meta text-fg-muted">Sans échéance</span>;
  const late = days < 0;
  return (
    <span className={cx('inline-flex items-center gap-1 text-meta', late ? 'font-semibold text-danger-fg' : 'text-fg-muted')}>
      <Icon name={late ? 'alert' : 'clock'} size={12} />
      <span className="first-letter:uppercase">{relativeDue(days)}</span>
      <span className="text-fg-muted font-normal">· {formatShortDate(date)}</span>
    </span>
  );
}

// kind: 'overdue' | 'today' | 'toSign'
function WorkOrderRow({ wo, kind, user, onChanged, onSign }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const link = `/bons-de-service/${wo.id}`;
  const canStart = (wo.status === 'open' || wo.status === 'assigned') && (user?.role === 'admin' || Number(wo.assigned_to) === Number(user?.id));

  const start = async () => {
    setBusy(true);
    try {
      const res = await axios.post(`/api/work-orders/${wo.id}/status`, { status: 'in_progress' });
      toast.success(res.queued ? `Démarrage enregistré hors ligne : ${wo.title}` : `Bon démarré : ${wo.title}`);
      await onChanged();
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de démarrer le bon de service'));
    } finally {
      setBusy(false);
    }
  };

  let action;
  if (kind === 'toSign') {
    action = <Button size="sm" variant="primary" icon="pencil" onClick={() => onSign(wo)} aria-label={`Signer le rapport : ${wo.title}`}>Signer</Button>;
  } else if (canStart) {
    action = <Button size="sm" variant="secondary" icon="play" loading={busy} onClick={start} aria-label={`Démarrer : ${wo.title}`}>Démarrer</Button>;
  } else {
    action = <Button as={Link} to={link} size="sm" variant="secondary" iconRight="arrow-right" aria-label={`Ouvrir : ${wo.title}`}>Ouvrir</Button>;
  }

  return (
    <Row
      link={link}
      main={wo.title}
      sub={[wo.client_name, wo.equipment_name].filter(Boolean).join(' · ')}
      meta={(
        <>
          <StatusBadge status={wo.status} showOverdue={false} />
          <PriorityBadge priority={wo.priority} />
          <DueText days={wo.days_until} date={wo.due_date} closedAt={kind === 'toSign' ? wo.completed_at : null} />
        </>
      )}
      action={action}
    />
  );
}

/**
 * A "what to do now" card: title + count, up to 8 rows, an empty line when there is nothing,
 * and a link to the full filtered list when there are more rows than shown.
 */
export function WorkOrderCard({ id, title, tone, icon, bucket, kind, user, emptyText, allLink, allLabel, onChanged, onSign, className }) {
  const rows = bucket?.rows || [];
  const count = bucket?.count || 0;
  return (
    <Card
      padding="md"
      className={cx(className)}
      title={(
        <span className="inline-flex items-center gap-2">
          <Icon name={icon} size={18} className={count > 0 && tone === 'danger' ? 'text-danger-fg' : 'text-fg-muted'} />
          {title}
          <Badge tone={count > 0 ? tone : 'neutral'}>{count}</Badge>
        </span>
      )}
      data-testid={`card-${id}`}
    >
      {rows.length === 0 ? (
        <p className="flex items-center gap-2 py-3 text-sm text-fg-muted">
          <Icon name="check" size={16} className="text-success-fg" />
          {emptyText}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {rows.map((wo) => <WorkOrderRow key={wo.id} wo={wo} kind={kind} user={user} onChanged={onChanged} onSign={onSign} />)}
          </ul>
          {count > rows.length && (
            <div className="pt-3">
              <Link to={allLink} className={cx('inline-flex items-center gap-1 min-h-touch md:min-h-0 text-sm font-medium text-primary-fg hover:underline', FOCUS_LINK)}>
                {allLabel(count)}
                <Icon name="arrow-right" size={14} />
              </Link>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

const SEVERITY_TONE = { danger: 'danger', warning: 'warning' };

/**
 * "À surveiller": EPI, maintenance and stock in ONE list, most severe first. Severity is
 * colour + icon + the words ("Expiré le 22 oct."), so an expired item never looks like a valid one.
 */
export function WatchCard({ items, className }) {
  const [all, setAll] = useState(false);
  const LIMIT = 6;
  const shown = all ? items : items.slice(0, LIMIT);
  const dangerCount = items.filter((i) => i.severity === 'danger').length;
  return (
    <section id="a-surveiller" aria-labelledby="watch-title" tabIndex={-1} className={cx('scroll-mt-4 outline-none', className)} data-testid="card-watch">
      <Card
        title={(
          <span id="watch-title" className="inline-flex items-center gap-2">
            <Icon name="alert" size={18} className={dangerCount > 0 ? 'text-danger-fg' : 'text-fg-muted'} />
            À surveiller
            <Badge tone={dangerCount > 0 ? 'danger' : items.length > 0 ? 'warning' : 'neutral'}>{items.length}</Badge>
          </span>
        )}
      >
        {items.length === 0 ? (
          <p className="flex items-center gap-2 py-3 text-sm text-fg-muted">
            <Icon name="check" size={16} className="text-success-fg" />
            Rien à surveiller : aucun EPI à renouveler, aucune maintenance à prévoir dans les 30 jours.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {shown.map((it) => (
                <Row
                  key={it.key}
                  link={`/clients/${it.clientId}?tab=${it.tab}`}
                  main={it.title}
                  sub={`${it.typeLabel} · ${it.clientName}`}
                  meta={(
                    <>
                      <Badge tone={SEVERITY_TONE[it.severity]} icon={it.icon}>{it.badge}</Badge>
                      {it.detail && <span className="text-meta text-fg-muted first-letter:uppercase">{it.detail}</span>}
                    </>
                  )}
                  action={<Button as={Link} to={`/clients/${it.clientId}?tab=${it.tab}`} size="sm" variant="secondary" iconRight="arrow-right" aria-label={`${it.cta} : ${it.title}`}>{it.cta}</Button>}
                />
              ))}
            </ul>
            {items.length > LIMIT && (
              <div className="pt-3">
                <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll((v) => !v)} icon={all ? 'chevron-up' : 'chevron-down'}>
                  {all ? 'Afficher moins' : `Afficher les ${items.length - LIMIT} autres`}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}

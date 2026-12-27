-- Read-only examples. Run with a SELECT-only account. All dates are UTC.
SET time_zone = '+00:00';
SET @asof = UNIX_TIMESTAMP();
SET @start = UNIX_TIMESTAMP(UTC_DATE() - INTERVAL 29 DAY);

-- Daily active browsers, sessions touching the date and event-time estimates.
SELECT DATE(FROM_UNIXTIME(e.occurred)) AS day_utc,
       COUNT(DISTINCT v.id) AS browsers, COUNT(DISTINCT s.id) AS visits,
       SUM(e.kind='page') AS pages, SUM(e.seconds) AS active_seconds
FROM events e JOIN sessions s ON s.id=e.session_id JOIN visitors v ON v.id=s.visitor_id
WHERE v.expires>@asof AND e.occurred BETWEEN @start AND @asof
GROUP BY day_utc ORDER BY day_utc;

-- Which experiments attract repeat exploration in different sessions?
SELECT section, COUNT(*) AS browsers, SUM(visits>1) AS repeat_browsers
FROM (
  SELECT e.section, s.visitor_id, COUNT(DISTINCT s.id) AS visits
  FROM events e JOIN sessions s ON s.id=e.session_id JOIN visitors v ON v.id=s.visitor_id
  WHERE v.expires>@asof AND e.occurred BETWEEN @start AND @asof
    AND e.kind IN ('open','active','milestone')
  GROUP BY e.section, s.visitor_id
) AS engagement GROUP BY section ORDER BY repeat_browsers DESC;

-- Replace with the full alias shown in Memory. Deliberately exclude token hashes.
SET @browser = '0000000000000000';
SELECT FROM_UNIXTIME(e.occurred) AS at_utc, s.id AS visit, s.source, s.browser, s.os, s.device,
       e.section, e.kind, e.element, e.seconds, e.frame, e.x, e.y, e.zoom
FROM visitors v JOIN sessions s ON s.visitor_id=v.id JOIN events e ON e.session_id=s.id
WHERE v.alias=@browser AND v.expires>@asof ORDER BY e.occurred,e.id;

<?php
declare(strict_types=1);
// Same-origin JSON only. Configuration lives one level above the document root.
ini_set('display_errors', '0');
date_default_timezone_set('UTC');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

function finish(array $data, int $status = 200): never {
    global $db;
    if (isset($db) && $db->inTransaction()) {
        if ($status < 400) $db->commit(); else $db->rollBack();
    }
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}
function fail(int $code): never { finish(['error' => $code], $code); }
function query(string $sql, array $args = []): PDOStatement {
    global $db;
    $stmt = $db->prepare($sql);
    $stmt->execute($args);
    return $stmt;
}
function rows(string $sql, array $args = []): array { return query($sql, $args)->fetchAll(); }
function token(): string { return bin2hex(random_bytes(32)); }
function tokenHash(string $value): string { return hash('sha256', $value); }
function cookieName(string $key): string {
    global $secure;
    return ($secure ? '__Host-' : 'local-').'lpt-'.$key;
}
function readToken(string $key): string {
    $value = $_COOKIE[cookieName($key)] ?? '';
    return is_string($value) && preg_match('/^[0-9a-f]{64}$/D', $value) ? $value : '';
}
function cookieFor(string $key, string $value, int $expires): void {
    global $secure;
    setcookie(cookieName($key), $value, [
        'expires'=>$expires, 'path'=>'/', 'secure'=>$secure,
        'httponly'=>true, 'samesite'=>'Strict'
    ]);
}
function limitRequests(string $kind, int $limit): void {
    global $now;
    $bucket = $kind.'-'.intdiv($now,60);
    query('INSERT INTO intake_limits VALUES (?,1,?) ON DUPLICATE KEY UPDATE hits=hits+1', [$bucket,$now+120]);
    if (query('SELECT hits FROM intake_limits WHERE bucket=?',[$bucket])->fetchColumn() > $limit) fail(429);
}
function oneOf(mixed $value, string $choices): string {
    if (!is_string($value) || !in_array($value, explode(' ', $choices), true)) fail(422);
    return $value;
}
function integer(mixed $n, int $low, int $high): int {
    if (!is_int($n) || $n < $low || $n > $high) fail(422);
    return $n;
}
const SECTIONS = 'board about papers contact map quiver paths torus flow wukong ranking auction galois collisions cities forbidden mckay garden';
const FRAMES = 'board cities1 cities2 forbidden symmetry quiver paths torus flow wukong ranking auction galois collisions';
const CONTROLS = 'none map home exit next contact about papers draw hand erase undo redo plus minus reset restore copy close en fr cv paper mail network color reveal clear trefoil hopf edge path parameter shape mass record crowd place play-sound restart encore buy flow-run flow-field flow-why puzzle-why loopL loopR ade-sound ade-back ade-info ade-ring experiment sketch spin flower secret solved portal';
function events(mixed $input): array {
    if (!is_array($input) || !array_is_list($input) || count($input)>24 || !$input) fail(422);
    $out=[]; $sum=0;
    foreach ($input as $e) {
        if (!is_array($e) || array_diff(array_keys($e),['kind','section','element','seconds','age','pos'])) fail(422);
        $kind=oneOf($e['kind']??null,'page open click pan zoom active milestone');
        $sec=integer($e['seconds']??0,0,30);
        $sum+=$sec;
        if (($kind==='active') !== ($sec>0) || $sum>60) fail(422);
        $pos=[null,null,null,null];
        if (isset($e['pos'])) {
            $p=$e['pos'];
            if (!is_array($p) || !array_is_list($p) || count($p)!==4) fail(422);
            $pos=[oneOf($p[0],FRAMES),integer($p[1],-1000000,1000000),integer($p[2],-1000000,1000000),integer($p[3],-3,12)];
        }
        $out[]=[integer($e['age']??0,0,60),$kind,oneOf($e['section']??null,SECTIONS),
            oneOf($e['element']??'none',CONTROLS),$sec,...$pos];
    }
    return $out;
}
function history(array $visitor, int $before): array {
    unset($visitor['token_hash']);
    $id=$visitor['id']; unset($visitor['id']);
    $list=rows('SELECT e.id, e.occurred, e.kind, e.section, e.element, e.seconds,
        e.frame,e.x,e.y,e.zoom,s.started,s.last_seen,s.source,s.browser,s.device,s.os
        FROM sessions s JOIN events e ON s.id=e.session_id
        WHERE s.visitor_id=? AND e.id<? ORDER BY e.id DESC LIMIT 101',[$id,$before]);
    $more=count($list)>100;
    if ($more) array_pop($list);
    return ['visitor'=>$visitor, 'events'=>$list,'before'=>$more ? end($list)['id'] : null];
}
function report(int $start, int $end): array {
    global $now,$config;
    // Include the preceding 29 days to compute rolling counts on the first chart day.
    $join=' FROM events e JOIN sessions s ON s.id=e.session_id JOIN visitors v ON v.id=s.visitor_id
            WHERE v.expires>? AND e.occurred>=? AND e.occurred<? ';
    $args=[$now,$start,$end];
    $daily=rows('SELECT FLOOR(e.occurred/86400) AS day,v.alias,v.created,s.id,s.started,
        s.source,s.browser,s.device,s.os,SUM(e.seconds) AS duration,COUNT(*) AS n,
        SUM(e.kind="page") AS pages'.$join.'
        GROUP BY day,v.alias,v.created,s.id,s.started,s.source,s.browser,s.device,s.os
        ORDER BY day DESC LIMIT 30001',[$now,$start-29*86400,$end]);
    $groups=rows('SELECT e.section,e.kind,e.element,COUNT(*) AS n,
        COUNT(DISTINCT v.id) AS visitors,SUM(e.seconds) AS duration'.$join.'
        GROUP BY e.section,e.kind,e.element ORDER BY n DESC',$args);
    $regions=rows('SELECT e.section,COUNT(DISTINCT v.id) AS visitors,
        SUM(e.seconds) AS duration, SUM(e.kind="open") AS opens'.$join."
        AND e.kind IN ('open','active','milestone') GROUP BY e.section",$args);
    $points=rows('SELECT e.frame,e.x,e.y,e.zoom, SUM(e.seconds) AS duration,
        SUM(e.kind IN ("click","open","milestone")) AS clicks,
        SUM(e.kind IN ("pan","zoom")) AS moves'.$join.'
        AND e.frame IS NOT NULL GROUP BY e.frame,e.x,e.y,e.zoom ORDER BY duration DESC LIMIT 15001',$args);
    return ['daily'=>$daily,'groups'=>$groups,'regions'=>$regions,'points'=>$points,
        'demo'=>$config['demo']??false,'now'=>$now,'limited'=>count($daily)>30000 || count($points)>15000];
}
try {
    if ($_SERVER['REQUEST_METHOD']!=='POST') fail(405);
    if (($_SERVER['HTTP_X_BOARD']??'')!=='1' || ($_SERVER['CONTENT_TYPE']??'')!=='application/json'
        || !empty($_SERVER['QUERY_STRING'])) fail(403);
    if ((int)($_SERVER['CONTENT_LENGTH']??0)>16384) fail(413);
    $configPath=dirname(__DIR__).'/blackboard-private.php';
    if (!is_file($configPath)) fail(503);
    $config=require $configPath;
    $secure=str_starts_with($config['origin'],'https://');
    if ((!$secure && !($config['demo']??false)) || ($_SERVER['HTTP_ORIGIN']??'')!==$config['origin']) fail(403);
    $body=json_decode(file_get_contents('php://input',false,null,0,16385),true,8);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($body)) fail(400);
    $action=oneOf($body['action']??null,'login logout report journey enroll resume track inspect erase');
    $now=time();
    $db=new PDO($config['dsn'],$config['user'],$config['password'],[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES=>false, PDO::ATTR_TIMEOUT=>3
    ]);
    $fields=match($action) {
        'login'=>['key'], 'report'=>['start','end'], 'journey'=>['alias','before'],
        'inspect'=>['before'], 'enroll'=>['consent'],
        'track'=>['source','browser','device','os','events'], default=>[]
    };
    if (array_diff(array_keys($body),['action',...$fields])) fail(422);
    if ($action==='login') {
        limitRequests('owner',15);
        if (!is_string($body['key']??null) || !hash_equals($config['owner_hash'],tokenHash($body['key']))) fail(401);
        $key=token();
        query('INSERT INTO owner_access VALUES(?,?)',[tokenHash($key),$now+3600]);
        cookieFor('owner',$key,$now+3600);
        finish(['ok'=>true]);
    }
    if (in_array($action,['report','journey','logout'],true)) {
        $owner=tokenHash(readToken('owner'));
        $until=query('SELECT expires FROM owner_access WHERE token_hash=? AND expires>?',[$owner,$now])->fetchColumn();
        if (!$until) fail(401);
        if ($action==='logout') {
            query('DELETE FROM owner_access WHERE token_hash=?',[$owner]);
            cookieFor('owner','',1);
            finish(['ok'=>true]);
        }
        if ($action==='journey') {
            if (!is_string($body['alias']??null) || !preg_match('/^[a-f0-9]{16}$/D',$body['alias'])) fail(422);
            $v=query('SELECT * FROM visitors WHERE alias=? AND expires>?',[$body['alias'],$now])->fetch();
            if (!$v) fail(404);
            finish(history($v,integer($body['before']??PHP_INT_MAX,1,PHP_INT_MAX)));
        }
        $start=integer($body['start']??null,0,$now);
        $end=integer($body['end']??null,$start+1,$start+90*86400);
        finish(report($start,$end)+['owner_seconds'=>$until-$now]);
    }

    $hash=tokenHash(readToken('visitor'));
    if ($action==='erase') {
        if (!readToken('visitor')) fail(410);
        query('DELETE FROM visitors WHERE token_hash=?',[$hash]);
        cookieFor('visitor','',1);
        cookieFor('session','',1);
        finish(['ok'=>true]);
    }
    if ($action==='enroll') {
        if (($body['consent']??null)!==1) fail(422);
        limitRequests('enroll',60);
    }
    $db->beginTransaction();
    $v=query('SELECT * FROM visitors WHERE token_hash=? AND expires>? FOR UPDATE',[$hash,$now])->fetch();
    if ($action==='enroll') {
        if (!$v) {
            $key=token();
            $expiry=$now+90*86400;
            query('INSERT INTO visitors(token_hash,alias,consent_version,created,expires) VALUES(?,?,1,?,?)',
                [tokenHash($key),bin2hex(random_bytes(8)),$now,$expiry]);
            cookieFor('visitor',$key,$expiry);
        }
        finish(['ok'=>true]);
    }
    if (!$v) fail(410);
    if ($action==='resume') finish(['ok'=>true]);
    $sid=readToken('session');
    $s=query('SELECT * FROM sessions WHERE token_hash=? AND visitor_id=? AND last_seen>?',
        [tokenHash($sid),$v['id'],$now-1800])->fetch();
    if ($action==='inspect') {
        finish(history($v,integer($body['before']??PHP_INT_MAX,1,PHP_INT_MAX))+
            ['session_expires'=>$s ? min($s['last_seen']+1800,$v['expires']) : null]);
    }
    $batch=events($body['events']??null);
    $source=oneOf($body['source']??null,'direct internal other google.com bing.com duckduckgo.com github.com linkedin.com reddit.com news.ycombinator.com x.com facebook.com');
    $browser=oneOf($body['browser']??null,'Safari Chrome Firefox Edge Other');
    $os=oneOf($body['os']??null,'Windows macOS Linux iOS Android Other');
    $device=oneOf($body['device']??null,'Desktop Tablet Mobile Other');
    if (!$s) {
        $sid=token();
        if (query('SELECT COUNT(*) FROM sessions WHERE visitor_id=? AND started>?',[$v['id'],$now-3600])->fetchColumn()>=30) fail(429);
        $started=max($v['created'],$now-max(array_column($batch,0)));
        query('INSERT INTO sessions(visitor_id,token_hash,started,last_seen,source,browser,device,os) VALUES(?,?,?,?,?,?,?,?)',
            [$v['id'],tokenHash($sid),$started,$now,$source,$browser,$device,$os]);
        $s=['id'=>$db->lastInsertId(),'started'=>$started];
    } else {
        $recent=query('SELECT COUNT(*) FROM events WHERE session_id=? AND occurred>=?',[$s['id'],$now-120])->fetchColumn();
        if ($recent+count($batch)>240) fail(429);
        query('UPDATE sessions SET last_seen=? WHERE id=?',[$now,$s['id']]);
    }
    $add=$db->prepare('INSERT INTO events(session_id,occurred,kind,section,element,seconds,frame,x,y,zoom) VALUES(?,?,?,?,?,?,?,?,?,?)');
    foreach ($batch as $row) {
        $age=array_shift($row);
        $add->execute([$s['id'],max($s['started'],$now-$age),...$row]);
    }
    cookieFor('session',$sid,min($now+1800,$v['expires']));
    finish(['ok'=>true]);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    http_response_code(503);
    echo '{"error":503}';
}

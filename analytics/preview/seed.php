<?php
if (PHP_SAPI!=='cli') exit(1);
$c=require dirname(__DIR__,2).'/blackboard-private.php';
if (empty($c['demo']) || $c['dsn']!=='mysql:host=db;dbname=blackboard_demo;charset=utf8mb4') exit(1);
$db=new PDO($c['dsn'],$c['user'],$c['password']);
$db->exec(file_get_contents(dirname(__DIR__).'/001.sql'));
if ($db->query("SELECT COUNT(*) FROM visitors")->fetchColumn()) exit;
$db->beginTransaction();
mt_srand(2026);
function offsetCell($spread) {
    return (int)round((mt_rand(-10,10)+mt_rand(-10,10)+mt_rand(-10,10))/10*$spread)*16;
}
function pick($a) {return $a[array_rand($a)];}
$v=$db->prepare('INSERT INTO visitors(token_hash,alias,consent_version,created,expires) VALUES (?,?,1,?,?)');
$s=$db->prepare('INSERT INTO sessions(visitor_id,token_hash,started,last_seen,source,browser,device,os) VALUES (?,?,?,?,?,?,?,?)');
$e=$db->prepare('INSERT INTO events(session_id,occurred,kind,section,element,seconds,frame,x,y,zoom) VALUES (?,?,?,?,?,?,?,?,?,?)');
$now=time()-1200;
for ($i=0;$i<420;$i++) {
    $first=$now-intval(pow(mt_rand(1,10000)/10000,1.5)*83*86400);
    $v->execute([bin2hex(random_bytes(32)),bin2hex(random_bytes(8)),$first,$first+90*86400]);
    $visitor=$db->lastInsertId();
    $client=pick([['Safari','Mobile','iOS'],['Chrome','Desktop','macOS'],['Chrome','Mobile','Android'],['Chrome','Desktop','Windows'],['Firefox','Desktop','Linux'],['Safari','Tablet','iOS']]);
    for ($t=$first;$t<=$now;$t+=mt_rand(1,16)*86400+mt_rand(0,1800)) {
        $length=mt_rand(1,7);
        $source=$t===$first ? pick(['google.com','github.com','github.com','direct','other','linkedin.com','reddit.com','direct']) : 'direct';
        $s->execute([$visitor,bin2hex(random_bytes(32)),$t,$t+$length*25,$source,...$client]);
        $sid=$db->lastInsertId();
        $e->execute([$sid,$t,'page','board','none',0,null,null,null,null]);
        for ($j=0;$j<$length;$j++) {
            $key=pick(['torus','quiver','torus','paths','wukong','ranking','quiver','galois','flow','about','papers','collisions','auction','board']);
            $frame=in_array($key,['about','papers'])?null:$key;
            $x=offsetCell(2.3); $y=offsetCell(1.6);
            if ($key==='board') { $x*=5; $y*=4; }
            if ($key==='quiver') $x+=pick([-64,64]);
            if ($key==='torus') $x+=pick([-80,80]);
            $pos=$frame ? [$frame,$x,$y,mt_rand(-1,2)] : [null,null,null,null];
            $at=$t+$j*25;
            $e->execute([$sid,$at,'open',$key,'none',0,...$pos]);
            $control=['torus'=>'hopf','quiver'=>'edge','paths'=>'path','ranking'=>'record','about'=>'cv','papers'=>'paper','collisions'=>'mass','auction'=>'buy','flow'=>'shape','wukong'=>'crowd','galois'=>'loopR','board'=>'draw'][$key];
            $e->execute([$sid,$at+4,'click',$key,$control,0,...$pos]);
            $e->execute([$sid,$at+24,'active',$key,'none',mt_rand(4,23),...$pos]);
            if ($frame) $e->execute([$sid,$at+25,'zoom',$key,'none',0,...$pos]);
        }
        if (mt_rand(1,100)>($t===$first?44:57)) break;
    }
}
$db->commit();

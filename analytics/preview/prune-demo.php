<?php
// Test the exact same CLI task with the ephemeral Docker database.
if (PHP_SAPI!=='cli' || __DIR__!=='/app/analytics/preview') exit(1);
define('DEMO_CONFIG','/app/blackboard-private.php');
require dirname(__DIR__).'/prune.php';

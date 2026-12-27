<?php
// Install as ~/blackboard-private.php outside public_html. Never commit real values.
return [
    'origin' => 'https://louispthibault.com',
    'dsn' => 'mysql:host=localhost;dbname=REPLACE;charset=utf8mb4',
    'user' => 'REPLACE', 'password' => 'REPLACE',
    'owner_hash' => 'REPLACE_WITH_SHA256_OF_RANDOM_OWNER_KEY',
];

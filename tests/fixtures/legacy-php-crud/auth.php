<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function require_auth(): int {
    if (empty($_SESSION['user_id'])) {
        header('Location: /login.php');
        exit;
    }
    return (int)$_SESSION['user_id'];
}

function e(?string $value): string {
    return htmlspecialchars($value ?? '', ENT_QUOTES, 'UTF-8');
}

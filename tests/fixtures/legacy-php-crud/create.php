<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

$user_id = require_auth();
$error = '';
$title = '';
$description = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $title = trim($_POST['title'] ?? '');
    $description = trim($_POST['description'] ?? '');

    if ($title === '') {
        $error = 'Title is required.';
    } else {
        $stmt = mysqli_prepare($conn, 'INSERT INTO items (user_id, title, description) VALUES (?, ?, ?)');
        mysqli_stmt_bind_param($stmt, 'iss', $user_id, $title, $description);
        mysqli_stmt_execute($stmt);
        mysqli_stmt_close($stmt);

        header('Location: /index.php');
        exit;
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Create Item - Legacy CRUD</title>
</head>
<body>
    <h1>Create Item</h1>
    <?php if ($error !== ''): ?>
        <p role="alert" style="color: red;"><?= e($error) ?></p>
    <?php endif; ?>
    <form method="POST" action="/create.php">
        <div>
            <label for="title">Title</label>
            <input id="title" name="title" type="text" value="<?= e($title) ?>">
        </div>
        <div>
            <label for="description">Description</label>
            <textarea id="description" name="description"><?= e($description) ?></textarea>
        </div>
        <button type="submit">Save Item</button>
        <a href="/index.php">Cancel</a>
    </form>
</body>
</html>

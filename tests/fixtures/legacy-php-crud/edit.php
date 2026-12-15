<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

$user_id = require_auth();
$id = (int)($_GET['id'] ?? $_POST['id'] ?? 0);

$stmt = mysqli_prepare($conn, 'SELECT id, title, description FROM items WHERE id = ? AND user_id = ? LIMIT 1');
mysqli_stmt_bind_param($stmt, 'ii', $id, $user_id);
mysqli_stmt_execute($stmt);
$result = mysqli_stmt_get_result($stmt);
$item = mysqli_fetch_assoc($result);
mysqli_stmt_close($stmt);

if (!$item) {
    http_response_code(404);
    die('Item not found.');
}

$error = '';
$title = $item['title'];
$description = $item['description'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $title = trim($_POST['title'] ?? '');
    $description = trim($_POST['description'] ?? '');

    if ($title === '') {
        $error = 'Title is required.';
    } else {
        $upd = mysqli_prepare($conn, 'UPDATE items SET title = ?, description = ? WHERE id = ? AND user_id = ?');
        mysqli_stmt_bind_param($upd, 'ssii', $title, $description, $id, $user_id);
        mysqli_stmt_execute($upd);
        mysqli_stmt_close($upd);

        header('Location: /index.php');
        exit;
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Edit Item - Legacy CRUD</title>
</head>
<body>
    <h1>Edit Item</h1>
    <?php if ($error !== ''): ?>
        <p role="alert" style="color: red;"><?= e($error) ?></p>
    <?php endif; ?>
    <form method="POST" action="/edit.php?id=<?= (int)$id ?>">
        <div>
            <label for="title">Title</label>
            <input id="title" name="title" type="text" value="<?= e($title) ?>">
        </div>
        <div>
            <label for="description">Description</label>
            <textarea id="description" name="description"><?= e($description) ?></textarea>
        </div>
        <button type="submit">Update Item</button>
        <a href="/index.php">Cancel</a>
    </form>
</body>
</html>

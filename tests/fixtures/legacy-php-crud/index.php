<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

$user_id = require_auth();

$stmt = mysqli_prepare($conn, 'SELECT id, title, description, created_at FROM items WHERE user_id = ? ORDER BY id DESC');
mysqli_stmt_bind_param($stmt, 'i', $user_id);
mysqli_stmt_execute($stmt);
$result = mysqli_stmt_get_result($stmt);
$items = mysqli_fetch_all($result, MYSQLI_ASSOC);
mysqli_stmt_close($stmt);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Items - Legacy CRUD</title>
</head>
<body>
    <header>
        <h1>Items</h1>
        <p>Welcome, <?= e($_SESSION['user_name'] ?? 'User') ?> | <a href="/logout.php">Log Out</a></p>
        <p><a href="/create.php">Create New Item</a></p>
    </header>

    <?php if (empty($items)): ?>
        <p>No items found.</p>
    <?php else: ?>
        <table>
            <thead>
                <tr>
                    <th>Title</th>
                    <th>Description</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php foreach ($items as $item): ?>
                    <tr>
                        <td><?= e($item['title']) ?></td>
                        <td><?= e($item['description']) ?></td>
                        <td>
                            <a href="/edit.php?id=<?= (int)$item['id'] ?>">Edit</a>
                            <form method="POST" action="/delete.php" style="display:inline;">
                                <input type="hidden" name="id" value="<?= (int)$item['id'] ?>">
                                <button type="submit">Delete</button>
                            </form>
                        </td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    <?php endif; ?>
</body>
</html>

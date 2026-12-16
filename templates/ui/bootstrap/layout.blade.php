<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', '{{PROJECT_NAME}}')</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
    <style>
        body { background: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
        .swm-sidebar { width: 256px; min-height: 100vh; background: #0f172a; color: #e2e8f0; }
        .swm-sidebar .nav-link { color: #cbd5e1; padding: .55rem 1rem; border-radius: .375rem; }
        .swm-sidebar .nav-link:hover, .swm-sidebar .nav-link.active { background: #1e293b; color: #fff; }
        .swm-marquee { overflow: hidden; white-space: nowrap; }
        .swm-marquee-track { display: inline-block; padding-left: 100%; animation: swmScroll 18s linear infinite; }
        .swm-marquee:hover .swm-marquee-track { animation-play-state: paused; }
        @keyframes swmScroll { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }
        @media print { .no-print, .swm-sidebar { display: none !important; } }
    </style>
</head>
<body>
<div class="d-flex">
    <aside class="swm-sidebar p-3 d-none d-lg-block no-print">
        <div class="fw-bold fs-5 mb-4 text-white">{{PROJECT_NAME}}</div>
        @if(isset($dynamicMenus) && count($dynamicMenus) > 0)
            <ul class="nav flex-column gap-1">
                @foreach($dynamicMenus as $idx => $menu)
                    @php
                        $children = $menu['children'] ?? [];
                        $hasActive = collect($children)->contains(fn($c) => url()->current() === ($c['url'] ?? ''));
                    @endphp
                    @if(count($children) > 0)
                        <li class="nav-item">
                            <a class="nav-link d-flex justify-content-between align-items-center" data-bs-toggle="collapse" href="#menuGroup{{ $idx }}" aria-expanded="{{ $hasActive ? 'true' : 'false' }}">
                                <span>{{ $menu['label'] }}</span>
                                <i class="bi bi-chevron-down small"></i>
                            </a>
                            <div class="collapse {{ $hasActive ? 'show' : '' }} ps-3" id="menuGroup{{ $idx }}">
                                @foreach($children as $child)
                                    <a class="nav-link small {{ url()->current() === ($child['url'] ?? '') ? 'active' : '' }}" href="{{ $child['url'] }}">{{ $child['label'] }}</a>
                                @endforeach
                            </div>
                        </li>
                    @else
                        <li class="nav-item">
                            <a class="nav-link {{ url()->current() === ($menu['url'] ?? '') ? 'active' : '' }}" href="{{ $menu['url'] ?? '#' }}">{{ $menu['label'] }}</a>
                        </li>
                    @endif
                @endforeach
            </ul>
        @else
            <ul class="nav flex-column gap-1">
                <li class="nav-item"><a class="nav-link active" href="{{ url('/items') }}">Dashboard</a></li>
            </ul>
        @endif
    </aside>

    <main class="flex-grow-1 p-4">
        <header class="d-flex justify-content-between align-items-center pb-3 mb-4 border-bottom no-print">
            <h1 class="h5 mb-0 fw-semibold">@yield('portal_title', '{{PROJECT_NAME}}')</h1>
            @auth
                <form method="POST" action="{{ url('/logout') }}" class="m-0">
                    @csrf
                    <button type="submit" class="btn btn-outline-danger btn-sm">Logout</button>
                </form>
            @endauth
        </header>

        @if(session('status'))
            <div class="alert alert-success">{{ session('status') }}</div>
        @endif
        @if($errors->any())
            <div class="alert alert-danger"><ul class="mb-0">@foreach($errors->all() as $e)<li>{{ $e }}</li>@endforeach</ul></div>
        @endif

        @yield('content')
    </main>
</div>

<div class="modal fade" id="swmPreviewModal" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered">
        <div class="modal-content">
            <div class="modal-header py-2"><h6 class="modal-title" id="swmPreviewTitle">Preview</h6><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <div class="modal-body text-center"><img id="swmPreviewImg" src="" alt="Preview" class="img-fluid rounded"></div>
        </div>
    </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>

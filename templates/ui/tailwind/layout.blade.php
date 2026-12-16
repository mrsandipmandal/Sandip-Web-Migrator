<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', '{{PROJECT_NAME}}')</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
        .swm-marquee { overflow: hidden; white-space: nowrap; }
        .swm-marquee-track { display: inline-block; padding-left: 100%; animation: swmScroll 18s linear infinite; }
        .swm-marquee:hover .swm-marquee-track { animation-play-state: paused; }
        @keyframes swmScroll { 0% { transform: translateX(0); } 100% { transform: translateX(-100%); } }
        @media print { .no-print, .swm-sidebar { display: none !important; } }
    </style>
</head>
<body class="bg-slate-50 text-slate-800 antialiased">
<div class="min-h-screen flex">
    <aside class="swm-sidebar w-64 bg-slate-900 text-slate-200 p-4 hidden lg:block no-print">
        <div class="font-bold text-lg text-white mb-6">{{PROJECT_NAME}}</div>
        @if(isset($dynamicMenus) && count($dynamicMenus) > 0)
            <nav class="space-y-1">
                @foreach($dynamicMenus as $idx => $menu)
                    @php
                        $children = $menu['children'] ?? [];
                        $hasActive = collect($children)->contains(fn($c) => url()->current() === ($c['url'] ?? ''));
                    @endphp
                    @if(count($children) > 0)
                        <details {{ $hasActive ? 'open' : '' }} class="group">
                            <summary class="cursor-pointer px-3 py-2 rounded-md hover:bg-slate-800 flex justify-between items-center text-sm font-medium">
                                <span>{{ $menu['label'] }}</span>
                            </summary>
                            <div class="pl-4 mt-1 space-y-1">
                                @foreach($children as $child)
                                    <a href="{{ $child['url'] }}" class="block px-3 py-1.5 rounded text-sm {{ url()->current() === ($child['url'] ?? '') ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800' }}">{{ $child['label'] }}</a>
                                @endforeach
                            </div>
                        </details>
                    @else
                        <a href="{{ $menu['url'] ?? '#' }}" class="block px-3 py-2 rounded-md text-sm font-medium {{ url()->current() === ($menu['url'] ?? '') ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800' }}">{{ $menu['label'] }}</a>
                    @endif
                @endforeach
            </nav>
        @else
            <nav class="space-y-1">
                <a href="{{ url('/items') }}" class="block px-3 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium">Dashboard</a>
            </nav>
        @endif
    </aside>

    <main class="flex-1 p-6">
        <header class="flex justify-between items-center pb-4 mb-6 border-b border-slate-200 no-print">
            <h1 class="text-xl font-semibold text-slate-900">@yield('portal_title', '{{PROJECT_NAME}}')</h1>
            @auth
                <form method="POST" action="{{ url('/logout') }}">
                    @csrf
                    <button type="submit" class="px-3 py-1.5 text-sm rounded border border-red-300 text-red-600 hover:bg-red-50">Logout</button>
                </form>
            @endauth
        </header>

        @if(session('status'))
            <div class="mb-4 p-3 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{{ session('status') }}</div>
        @endif
        @if($errors->any())
            <div class="mb-4 p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                <ul class="list-disc pl-5">@foreach($errors->all() as $e)<li>{{ $e }}</li>@endforeach</ul>
            </div>
        @endif

        @yield('content')
    </main>
</div>
</body>
</html>

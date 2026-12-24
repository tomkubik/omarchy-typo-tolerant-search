import "file:///usr/share/omarchy/shell/plugins/menu" as Upstream

// Reuses the stock Omarchy menu button unchanged. Keeping the bar-widget kind
// alongside menu ensures enabling this plugin replaces omarchy.menu in place on
// both horizontal and vertical bars without removing the top-bar button.
Upstream.BarWidget {
}

# Vantage Academy — Frontend reuse matrix

Academy Admin urmează limbajul Admin existent. React web **nu** se refolosește direct în React Native. Contractele de business se partajează separat, în `lib/academy` după aprobare.

Referințe obligatorii verificate pe v1.19.

## Layout și tokeni

| Capabilitate | Componentă | Path | Pagină referință | Funcție | Limitări | Reuse | Extensie |
|---|---|---|---|---|---|---|---|
| Layout Admin | `AppShell`, `Sidebar`, `Topbar` | `components/layout/app-shell.tsx`, `sidebar.tsx`, `topbar.tsx` | `app/(admin)/layout.tsx` | Shell, nav, mobile | Nav din `lib/nav.ts` | Obligatoriu | Doar item nav Academy, după freeze v1.18 |
| Design tokens | CSS variables | `app/globals.css`, `tailwind.config.ts` | toate paginile Admin | Dark + gold, `--radius` | Badge success/warning folosesc încă clase Tailwind hardcodate | Obligatoriu | Academy nu adaugă hex nou |
| Font Admin | Inter | `app/layout.tsx` / `globals.css` | Admin | Tipografie | `app/driver-profile/layout.tsx` folosește Cormorant — nu e Admin | Admin Academy = Inter | Nu amesteca profilul public |

## Tabel, header, stări

| Capabilitate | Componentă | Path | Referință | Funcție | Limitări | Reuse | Extensie |
|---|---|---|---|---|---|---|---|
| Page header | `PageHeader` | `components/common/page-header.tsx` | `app/(admin)/customers/page.tsx` | Titlu, subtitle, actions | — | Obligatoriu | Nu |
| Tabel | `DataTableShell` | `components/table/data-table-shell.tsx` | customers, bookings, vehicles, drivers | Search, filters, actions, sort, pagination, expand, empty, loading | Fără column picker persistent | Obligatoriu | Academy nu creează al doilea tabel |
| Tabel de bază | `DataTable` | `components/table/data-table.tsx` | prin Shell | Rânduri, sort, expand | — | Prin Shell | Nu |
| Toolbar | `TableToolbar` | `components/table/table-toolbar.tsx` | prin Shell | Search + sloturi | Search e input nativ, nu `Input` shadcn | Prin Shell | Nu |
| Paginare | `Pagination` | `components/table/pagination.tsx` | prin Shell | Page/size | — | Prin Shell | Nu |
| Empty | `EmptyState` | `components/common/empty-state.tsx` | prin DataTable | Empty | min-height mare | Obligatoriu | Nu |
| Loading | `LoadingSkeleton` | `components/common/loading-skeleton.tsx` | prin DataTable | table/card | — | Obligatoriu | Nu |
| Stats | `StatCard` | `components/common/stat-card.tsx` | dashboard/customers | KPI | Folosire inegală | Da | Nu pentru primul catalog dacă tabelul ajunge |

`app/(admin)/chauffeur-intelligence/page.tsx` folosește `<table>` HTML propriu. Nu este referință pentru Academy. `/chauffeur-intelligence` redirectează la `/drivers` (`next.config.ts`).

## Controale

| Capabilitate | Componentă | Path | Referință | Funcție | Limitări | Reuse | Extensie |
|---|---|---|---|---|---|---|---|
| Button | `Button` | `components/ui/button.tsx` | customers | Variante default/outline/ghost | — | Obligatoriu | Nu |
| Badge status | `Badge` | `components/ui/badge.tsx` | prices, intelligence | Status | Unele variante au culori Tailwind directe | Da | Preferă tokeni; nu crea Badge Academy |
| Badge compact | `Badge` | `components/common/badge.tsx` | unele ecrane | success/warning/error | Al doilea Badge | Nu introduce al treilea | Folosește unul, de preferat `components/ui/badge` |
| Dialog | `Dialog` | `components/ui/dialog.tsx` | customers, prices | Modal confirm/form | Nu e Drawer | Obligatoriu | Nu |
| Input | `Input` | `components/ui/input.tsx` | customers, prices | Text | — | Obligatoriu | Nu |
| Select | `Select` | `components/ui/select.tsx` | bookings, prices | Single select | — | Obligatoriu | Nu |
| Checkbox | `Checkbox` | `components/ui/checkbox.tsx` | customers, drivers | Boolean / bulk | Bulk real e pe documents/drivers | Da | Nu |
| Textarea | `Textarea` | `components/ui/textarea.tsx` | formulare Admin | Text lung | — | Da | Nu |
| Label | `Label` | `components/ui/label.tsx` | customers | Label | — | Da | Nu |
| Tabs | `Tabs` | `components/ui/tabs.tsx` | prices, DriverWorkspace | Secțiuni | — | Da | Nu |
| Dropdown | `DropdownMenu` | `components/ui/dropdown-menu.tsx` | customers.columns | Row actions | — | Da | Nu |
| Card | `Card` | `components/ui/card.tsx` | jobs/new | Container | — | Da | Nu |
| Date | `input type="date"` | `app/globals.css` | Admin | Date native dark | Fără DatePicker dedicat | Da | Componentă shared doar dacă Academy chiar cere interval complex |
| Upload | `FileDropzone` | `components/common/file-dropzone.tsx` | documente | PDF/foto, max 10MB | Alert nativ; 10MB poate fi mic pentru video | Parțial | Extensie shared pentru media Academy, nu dropzone paralel |
| Toast | `useToast` | `hooks/use-toast.ts` | drivers | title/description | Implementarea actuală face `alert()`; nu e toaster vizual | Obligatoriu același hook | Îmbunătățirea toast-ului e shared Admin, nu Academy-only |
| Wizard | `WizardProgress` | `components/jobs/wizard-progress.tsx` | `app/(admin)/jobs/new/page.tsx` | Pași | Cuplat de New Job | Pattern, nu import orb | Editor curs: pași Academy dacă e nevoie |
| Filtre | slot `filters` | `DataTableShell` | customers/bookings | Filtre custom | — | Obligatoriu | Nu |
| Bulk | documents API | `app/api/admin/documents/bulk-action/route.ts` | documents/drivers | Bulk documente | Nu e generic | Nu copia | Academy bulk doar dacă e nevoie reală |

## Lipsuri justificate

| Lipsă | De ce ar fi justificat | Shared sau Academy |
|---|---|---|
| Player video Admin preview | Nu există componentă video | Shared dacă și Documents/Communications au nevoie; altfel Academy preview |
| Lesson outline / curriculum editor | Nu există | Academy-specific la început; extras shared doar după al doilea consumator |
| Progress pe curs | `LoadingSkeleton` nu e progress de learning | Academy-specific |
| Switch / RadioGroup | Nu există în `components/ui` | Shared shadcn, dacă UI-ul Academy le cere; nu inventa primitive Academy |
| Toast vizual | `useToast` folosește `alert` | Shared Admin, nu fork Academy |

## Driver App

- Nu importa `DataTableShell` sau `Button` Admin în React Native.
- Partajează: statusuri, ids, progress DTO, certificate DTO, reguli de lock pe versiune publicată.
- Player-ul mobil se construiește în Driver App, după contract.

## Phase 1A prototype

Prototipul din `prototypes/vantage-academy/phase-1a/` reutilizează tokenii Admin și limbajul vizual al profilului șofer. Nu importă `DataTableShell` în runtime, pentru că prototipul este static și izolat de Next.js/auth. Contractul de tabel rămâne cel din `DataTableShell`. Implementarea de producție va importa componentele reale.

## Ce nu se face

- Nu se creează design system Academy.
- Nu se copiază CSS-ul de pe `profile.vantage-lane.com` în Admin.
- Nu se hardcodează culori în paginile Academy.

// Trang quản lý danh mục — Server Component fetch data, Client Component render UI.
// Danh mục với bộ lọc và hành động quản lý.
// Full i18n qua Paraglide messages.
//
// CategoryPageSections: client wrapper owns editingCategory state. Trước đây
// page-level <CategoryForm /> + list-level <CategoryForm /> đều render <Dialog>
// portal → dual-mount race, Base UI Dialog v2 trigger context bị collide nên
// click Sửa / Xoá trong list không mở dialog. Lift state lên wrapper, single
// <CategoryForm> instance controlled.
//
// Mobile (<md): header không sticky, title nhỏ hơn (text-2xl vs 4xl), Tạo danh
// mục button full-width primary ở dưới filter bar thay vì cạnh title (tránh
// overlap trên viewport 390px). Desktop (≥md) giữ layout sticky + title lớn.
import { listCategories } from '@/features/categories/actions';
import { CategoryPageSections } from '@/features/categories/category-page-sections';
import * as m from '@/paraglide/messages';

export default async function CategoriesPage() {
  const categories = await listCategories();

  return (
    <div className="space-y-4 px-4 py-6 md:space-y-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      <CategoryPageSections
        categories={categories}
        header={
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
            <div className="min-w-0">
              {/* Mobile: text-2xl để vừa 1 dòng "DANH MỤC" trên 390px.
                  Desktop: text-4xl cho editorial feel. */}
              <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight md:text-3xl">
                {m.categories_page_title()}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground md:mt-2">
                {m.categories_page_subtitle()}
              </p>
            </div>

          </div>
        }
      />
    </div>
  );
}
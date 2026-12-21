import { PageHeader } from "@/components/PageHeader";
import { IrregularTabs } from "@/components/IrregularTabs";

export default function IrregularPage() {
  return (
    <>
      <PageHeader
        eyebrow="IRREGULAR"
        title="イレギュラー申請"
        subtitle="通勤交通費・外出交通費の申請に漏れてしまった分は、こちらから申請します。管理部が内容を確かめてから集計に入れます。"
      />
      <IrregularTabs />
    </>
  );
}

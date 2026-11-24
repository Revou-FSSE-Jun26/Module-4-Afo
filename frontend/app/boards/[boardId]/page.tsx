import { BoardView } from "../../../components/board/BoardView";

export default async function BoardPage(props: PageProps<"/boards/[boardId]">) {
  const { boardId } = await props.params;
  return <BoardView boardId={boardId} />;
}

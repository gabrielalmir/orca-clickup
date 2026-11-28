import { Button, Callout, Spinner, Stack, Text, read } from 'orca'
import { lanes, type Lane } from '../state/requests'

export default function Feedback({ lane, label, retry }: { lane: Lane; label: string; retry?: () => void }) {
  const request = read(lanes)[lane]
  if (request?.busy) return <Spinner label={label} />
  if (!request?.error) return null
  return (
    <Callout tone="danger" title={label}>
      <Stack gap="xs">
        <Text>{request.error}</Text>
        {retry && <Button size="sm" variant="outline" onPress={retry}>Tentar novamente</Button>}
      </Stack>
    </Callout>
  )
}

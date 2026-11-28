import { Box, List, ListItem } from 'orca'
import type { Location } from '../../shared/protocol'

export default function LocationList({ label, options, selected, icon, onPick }: {
  label: string; options: Location[]; selected?: string; icon: 'folder' | 'layers' | 'file-text'; onPick: (option: Location) => void
}) {
  if (!options.length) return null
  return (
    <Box maxHeight={240} scroll="y">
      <List label={label}>
        {options.map(option => <ListItem key={option.id} title={option.name} icon={icon}
          current={option.id === selected} onPress={() => onPick(option)} />)}
      </List>
    </Box>
  )
}

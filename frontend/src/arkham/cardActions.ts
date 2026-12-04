/* Which game choices belong to a card on the table. Shared by the card
 * components themselves (Location.vue, Enemy.vue, Asset.vue) and the mobile
 * tap bottom sheet (MobileCardSheet.vue), so the sheet offers exactly the
 * actions the card would offer in place.
 *
 * String-literal message tags (not the MessageType enum) keep the runtime
 * import graph free of the enum-bearing Message module. */
import { actionsToList } from '@/arkham/types/Action'
import type { AbilityLabel, Message } from '@/arkham/types/Message'

export function isLocationCardAction(
  c: Message,
  locationId: string,
  gridLabel: string,
  abilityCount: number,
): boolean {
  if (c.tag === 'TargetLabel') return c.target.contents === locationId
  if (c.tag === 'GridLabel') return c.gridLabel === gridLabel

  // we also allow the move action to cause card interaction
  if (c.tag === 'AbilityLabel' && 'contents' in c.ability.source) {
    return (
      c.ability.type.tag === 'ActionAbility' &&
      actionsToList(c.ability.type.actions).includes('Move') &&
      c.ability.source.contents === locationId &&
      c.ability.index === 104 &&
      abilityCount === 1
    )
  }

  return false
}

export function isLocationAbility(v: Message, locationId: string): v is AbilityLabel {
  if (v.tag === 'FightLabel' && v.enemyId === locationId) {
    return true
  }

  if (v.tag === 'FightLabelWithSkill' && v.enemyId === locationId) {
    return true
  }

  if (v.tag === 'EvadeLabel' && v.enemyId === locationId) {
    return true
  }

  if (v.tag === 'EvadeLabelWithSkill' && v.enemyId === locationId) {
    return true
  }

  if (v.tag !== 'AbilityLabel') {
    return false
  }

  const { source } = v.ability

  if (source.sourceTag === 'ProxySource') {
    if ('contents' in source.source) {
      return source.source.contents === locationId
    }
  } else if (source.tag === 'LocationSource') {
    return source.contents === locationId
  }

  return false
}

export function isEnemyCardActionForId(c: Message, enemyId: string): boolean {
  return c.tag === 'TargetLabel' && c.target.contents === enemyId
}

export function isEnemyAbilityForId(v: Message, enemyId: string): v is AbilityLabel {
  if (v.tag === 'FightLabel' && v.enemyId === enemyId) {
    return true
  }

  if (v.tag === 'FightLabelWithSkill' && v.enemyId === enemyId) {
    return true
  }

  if (v.tag === 'EvadeLabel' && v.enemyId === enemyId) {
    return true
  }

  if (v.tag === 'EvadeLabelWithSkill' && v.enemyId === enemyId) {
    return true
  }

  if (v.tag === 'EngageLabel' && v.enemyId === enemyId) {
    return true
  }

  if (v.tag !== 'AbilityLabel') {
    return false
  }

  const { source } = v.ability

  if (source.sourceTag === 'ProxySource') {
    if ('contents' in source.source) {
      return source.source.contents === enemyId
    }
  } else if (source.tag === 'EnemySource') {
    return source.contents === enemyId
  }

  return false
}

export function isAssetCardAction(c: Message, assetId: string, assetCardId: string): boolean {
  if (c.tag === 'TargetLabel') {
    return c.target.contents === assetId || c.target.contents === assetCardId
      || `c${assetId}` === c.target.contents
  }

  return false
}

export function isAssetAbility(v: Message, assetId: string, placementTag: string): v is AbilityLabel {
  if (v.tag === 'FightLabel' && v.enemyId === assetId) {
    return true
  }

  if (v.tag === 'FightLabelWithSkill' && v.enemyId === assetId) {
    return true
  }

  if ((v.tag === 'EvadeLabel' || v.tag === 'EvadeLabelWithSkill') && v.enemyId === assetId) {
    return true
  }

  if (v.tag !== 'AbilityLabel') {
    return false
  }

  const { source } = v.ability

  if (source.sourceTag === 'ProxySource') {
    if (source.source.tag === 'CardCodeSource') {
      return 'contents' in source.originalSource && source.originalSource.contents === assetId
    }
    if ('contents' in source.source) {
      return source.source.contents === assetId
    }
  } else if (source.tag === 'AssetSource') {
    return source.contents === assetId && placementTag !== 'StillInDiscard'
  }

  return false
}
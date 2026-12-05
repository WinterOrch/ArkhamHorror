#!/usr/bin/env python3
"""Independent zh-cn P2 readability/accuracy review — apply adjudicated revisions.

Only P2-added keys are touched. P1 modifierPanel 6 keys and all upstream files
are untouched. Grounding: official card DB (frontend/public/cards_zh-cn.json),
P1 zh-cn locale anchors, and the Haskell engine (backend/arkham-api).
"""
import json, sys, collections

ROOT = "/home/kumiko/ArkhamHorror"

# key -> (old, new, rationale)
MOD = {
    # --- upkeep: official card DB 补给阶段 (43 cards) beats catalog 准备 ---
    "AlternateUpkeepDraw": ("替代准备阶段抽牌", "替代补给阶段抽牌", "upkeep 从官方卡DB『补给阶段』(43卡实证)"),
    "DoNotCollectResourcesDuringUpkeep": ("准备阶段不获取资源", "补给阶段不获取资源", "同上"),
    "DoesNotReadyDuringUpkeep": ("准备阶段不重整", "补给阶段不重整", "同上"),
    "MayChooseNotToTakeUpkeepResources": ("可选择不获取准备阶段资源", "可选择不获取补给阶段资源", "同上"),
    "UpkeepResources": ("准备阶段资源", "补给阶段资源", "同上"),
    # --- terminology conflicts resolved against DB / P1 ---
    "SwarmingValue": ("蜂群值", "蜂拥值", "swarming 官方卡DB=蜂拥(21卡)，P1 base.json swarmCards=蜂拥卡"),
    "NoInitialSwarm": ("无初始蜂群", "无初始蜂拥卡", "同上；swarm card=蜂拥卡"),
    "ForceConcealedPlacement": ("强制隐蔽放置", "强制隐匿放置", "concealed 官方卡DB=隐匿(105卡)，P1 TSK base=隐匿小卡；避免与 shroud=隐蔽值 冲突"),
    "RemoveConcealed": ("移除隐蔽", "移除隐匿", "同上"),
    "Foresight": ("预见", "先见", "卡DB 08064 官方卡名=先见"),
    "Barricades": ("路障", "屏障封锁", "卡DB 01038 Barricade=屏障；与 CanIgnoreBarriers=可忽略屏障 统一；en=Barricaded 为状态"),
    "ChuckFergus2Modifier": ("查克·费格斯2修正值", "查克·费格斯(2)修正值", "卡名查克·费格斯实证(60332)；(2) 标明等级2，避免『费格斯2』歧义"),
    # --- semantic fixes grounded in engine ---
    "CanIgnoreAspect": ("可忽略面向", "可忽略技能替代", "engine Aspect=InsteadOfAspect(技能替代，Empower Self)；『面向』错译"),
    "IsPointOfDamage": ("是伤害点", "计为1点伤害", "engine ArmInjury 等：可被治愈如同1点伤害(卡DB 08130 实证)"),
    "IsPointOfHorror": ("是恐惧点", "计为1点恐惧", "同上，恐惧侧"),
    "CanHealAtFull": ("可在满值时治疗", "未受损时也可治疗", "engine: remainingDamage>0 || canHealAtFull，无伤/无恐惧时允许治疗"),
    "AsIfTurn": ("视为回合", "视为你的回合", "engine Playable.hs doAsIfTurn：视为你的回合以打出卡牌"),
    "EnemyAttacksOverride": ("敌人攻击（覆盖）", "敌人攻击对象改变", "engine Enemy/Runner: override 替换敌人攻击对象选择；『覆盖』为程序术语"),
    "CanEvadeOverride": ("可躲避（覆盖）", "可躲避（无视限制）", "CriteriaOverride=无视限制许可；去程序术语"),
    "CanPlayWithOverride": ("可打出（覆盖）", "可打出（无视限制）", "同上"),
    "AlternateSuccess": ("替代成功", "成功改指其他目标", "engine Enemy/Runner: 成功效果转发至替代目标"),
    "AlternateSuccessfullInvestigation": ("替代成功调查", "调查成功改指其他目标", "engine Discover.hs: 调查成功重定向(William Webb/Prismatic Phenomenon)"),
    "NoStandardDamage": ("无标准伤害", "不造成默认伤害", "engine: 基础伤害置0(Sled Dogs/Gatling Gun)，默认伤害更易懂"),
    "ProvidesProxyUses": ("提供代理使用次数", "提供代用次数", "engine Cost.hs: 以其他资产使用次数代付；『代理』为程序术语"),
    "ActionsAreFree": ("行动免费", "行动无需支付行动费用", "官方卡DB口径『不支付其行动费用』；『免费』似价格用语"),
    "AutomaticallyFailIfSucceedByAtLeast": ("如果成功超过……则自动失败", "如果成功超过……或更多则自动失败", "AtLeast=≥；对齐 P1 modifier.automaticallyFailIfSucceedByAtLeast『超过{amount}或更多』"),
    "ModifierIfSucceededBy": ("如果成功超过……的修正值", "成功超出……时的修正值", "条件式标签，去掉生硬的『如果…的』结构"),
    "ResolvesFailedEffects": ("结算失败的效果", "失败时仍结算效果", "消除『结算失败』动宾歧义"),
    "CannotBeAdvancedByDoomThreshold": ("不能因毁灭阈值而推进", "毁灭达到阈值也不推进", "engine AgendaWantsToAdvance；直白陈述机制"),
    "DoomSubtracts": ("毁灭减去", "毁灭计为减项", "engine: doom 从阈值计数中减去；『毁灭减去』不成句"),
    "OtherDoomSubtracts": ("其他毁灭减去", "其他毁灭计为减项", "engine Game.hs otherDoomSubtracts：其他毁灭做减法"),
    "IgnoreOnSameLocation": ("忽略同一地点", "忽略同一地点限制", "engine: 移除能力同地点限制(Daniela Reyes 2)"),
    "CanResolveToken": ("可结算标记", "可结算混乱标记", "engine CanResolveToken ChaosTokenFace Target，明确为混乱标记"),
    "SkillTestAutomaticallySucceeds": ("自动成功", "技能检定自动成功", "对齐 P1 modifier.skillTestAutomaticallySucceeds 与 Fails 侧"),
    "DoNotRevealAnotherChaosToken": ("不再揭示一个混乱标记", "不额外揭示混乱标记", "『不再』误表时间；与 P1 revealAnotherChaosToken=额外揭示一个 对应"),
    "DrawGainsPeril": ("抽取获得危机", "抽取时获得危机", "补『时』成句；peril=危机 与 P1 log.drawsPeril 一致"),
    "MetaModifier": ("卡牌特定状态", "卡牌专属状态", "en='Card-specific state'；『专属』更自然"),
    "CountsAsInvestigatorForHunterEnemies": ("对猎手敌人视为调查员", "猎手敌人将其视为调查员", "主谓宾顺序更符合中文"),
    "CannotReceiveModifiersFromPlayerSources": ("不能接收玩家来源的修正值", "不受玩家来源修正值影响", "『接收修正值』生硬；机制即不受影响"),
    "OverwrittenSpawn": ("覆盖生成", "生成已改写", "en=Overwritten spawn，生成指令被改写；去程序术语"),
    "ForcedChaosTokenChange": ("强制混乱标记改变", "强制更换混乱标记", "『更换』比『改变』准确自然"),
    "SpawnNonEliteAtConnectingInstead": ("改为在连接处生成非精英", "改为在相连地点生成非精英", "『连接处』含糊，相连地点明确"),
    "InVictoryDisplayForCountingVengeance": ("在胜利区用于计算复仇", "在胜利区中计入复仇", "更简洁；vengeance=复仇(卡DB 21卡)"),
    "LoseVictory": ("失去胜利", "失去胜利点数", "与 GainVictory=胜利点数 对称，『失去胜利』歧义"),
    "AlternateEvadeField": ("替代躲避字段", "替代躲避值", "field=敌人躲避数值；『字段』为程序术语"),
    "AlternateFightField": ("替代攻击字段", "替代攻击值", "同上"),
    "PlayableModifierContexts": ("可打出修正值上下文", "可打出修正的适用范围", "engine [(CardMatcher,[Modifier])]；『上下文』为程序术语"),
    "IgnorePlayableModifierContexts": ("忽略可打出修正值上下文", "忽略可打出修正的适用范围", "同上"),
    "AdditionalCostToEnterMatching": ("进入匹配地点的额外费用", "进入符合条件地点的额外费用", "『匹配』为程序术语"),
    "CannotTriggerAbilityMatching": ("不能触发匹配的能力", "不能触发符合条件的能力", "同上"),
    "ResolveEffectsAgainMatch": ("再次结算匹配的效果", "再次结算符合条件的效果", "同上"),
    "InteractAsOneOf": ("互动时视为其中之一", "互动时视为下列之一", "后接选项列表，『下列』明确"),
    "NoMoreThanOneDamageOrHorrorAmongst": ("在……之间至多1点伤害或恐惧", "……之间合计至多1点伤害或恐惧", "补『合计』表达 amongst 总量限制"),
    "NonDirectDamageMustBeAssignToThisN": ("非直接伤害必须分配给此卡N点", "N点非直接伤害必须分配给此卡", "数量词前置，符合中文语序"),
    "OnlyFirstCopyCardCountsTowardMaximumHandSize": ("仅首张副本计入手牌上限最大值", "仅首张同名卡计入手牌上限最大值", "copy 官方口径=同名卡；『副本』为电子游戏术语"),
    "AttackDealsEitherDamageOrHorror": ("攻击造成伤害或恐惧之一", "攻击造成伤害或恐惧（二选一）", "『之一』翻译腔；（二选一）一眼可懂"),
    "BecomesFast": ("变成快速", "获得快速", "Fast=快速(卡DB 304卡)；与 AddKeyword=获得 句式统一"),
    "CanBecomeFast": ("可变成快速", "可获得快速", "同上"),
    "CanPlayTopmostOfDiscard": ("可打出弃牌堆最顶部卡牌", "可打出弃牌堆顶牌", "『最顶部』冗余；与 CanPlayTopOfDeck=可打出牌库顶牌 对称"),
    "ControlledAssetsCannotReady": ("控制的支援不能重整", "你控制的支援不能重整", "补『你』明确施事"),
    "ControlledCardsCannotReady": ("控制的卡牌不能重整", "你控制的卡牌不能重整", "同上"),
    "MustBeCommitted": ("必须被投入", "必须投入", "中文少用被动式"),
    "IfFailureModifier": ("如果失败修正值", "失败时的修正值", "『如果X修正值』不成句"),
    "IfSuccessfulModifier": ("如果成功修正值", "成功时的修正值", "同上"),
    "OnCommitCardModifier": ("投入卡牌时修正值", "投入卡牌时的修正值", "补『的』"),
    "WhileEnemyMovingModifier": ("敌人移动时修正值", "敌人移动时的修正值", "同上"),
    "FewerActions": ("更少行动", "行动数减少", "『更少X』翻译腔"),
    "FewerSlots": ("更少槽位", "槽位减少", "同上"),
    "FewerMatchingIcons": ("更少匹配图标", "匹配图标减少", "同上"),
    "FewerMatchingIconsPerCard": ("每张卡牌更少匹配图标", "每张卡匹配图标减少", "同上"),
    "RemoveSkillIcons": ("更少技能图标", "技能图标减少", "同上"),
    "TakeUpFewerSlots": ("占用更少槽位", "占用槽位减少", "同上"),
    "CannotBeEngaged": ("不能被交战", "不能与其交战", "交战为不及物动词，『被交战』不合语法"),
    "CannotBeEngagedBy": ("不能被……交战", "……不能与其交战", "同上"),
    "CannotBeEngagedByPlayerSourcesExcept": ("不能被玩家来源交战（……除外）", "玩家来源不能与其交战（……除外）", "同上"),
    "CannotBeDisengagedBy": ("不能被……解除交战", "……不能与其解除交战", "同上，主动式更自然"),
    "CannotBeEnteredBy": ("不能被……进入", "……不能进入", "进入不用被动式"),
    "MustPerformAbilityIfCan": ("如果可以则必须执行能力", "可以时必须执行该能力", "去『如果…则』翻译腔"),
    "UpgradeTargetIfAble": ("如果可以则升级目标", "可以时升级目标", "同上"),
    "CanCommitToSkillTestPerformedByAnInvestigatorAt": ("可投入位于……的调查员执行的技能检定", "可投入位于……的调查员的技能检定", "删冗余『执行的』，缩短 UI 长度"),
    "DamageDealtCalculation": ("造成伤害计算", "造成的伤害（计算值）", "计算值标注统一句式"),
    "CalculatedDifficulty": ("计算难度", "难度（计算值）", "『计算难度』似动宾短语；统一（计算值）句式"),
    "CalculatedSkillModifier": ("计算技能修正值", "技能修正值（计算值）", "同上"),
    "AnySkillValueCalculated": ("计算任意技能值", "任意技能值（计算值）", "同上"),
    "BaseSkillOfCalculated": ("计算基础技能", "基础技能（计算值）", "同上"),
    "ForMovementConnectedToWhen": ("用于在……时连接的移动", "用于……时相连地点间的移动", "原句拗口；明确是地点间移动"),
    "Blank": ("文本框空白", "文本框视为空白", "卡DB官方口径『文本框视为空白』(01068等)"),
    "BlankExceptForcedAbilities": ("文本框空白（强制能力除外）", "文本框视为空白（强制能力除外）", "同上"),
    "TraitRestrictedModifier": ("特性限制修正值", "特性限定修正值", "『限定』更贴近 restricted-to-trait 语义"),
    "NonTraitRestrictedModifier": ("非特性限制修正值", "非特性限定修正值", "同上"),
    "UseSkillInPlaceOf": ("使用技能代替", "以其他技能代替", "engine: 以另一技能替代原技能；原句缺宾语"),
    "UseSkillInsteadOf": ("使用技能而非", "改用其他技能", "engine False Surrender: 改用敏捷代替战斗/知识；原句悬空"),
}

GROUP = {"stats": ("印刷数值", "卡面数值", "Printed values=卡面印刷的数值；『印刷数值』似印刷业术语")}

TRAITS = {
    "Yhanthlei": ("伊汉斯莱", "伊哈·恩斯雷", "卡DB官方卡名 07181/07300/07320 均用『伊哈·恩斯雷』"),
    "OothNargai": ("乌斯·纳盖", "欧斯-纳尔盖", "卡DB 06139-06142 traits 官方=欧斯-纳尔盖(4卡投票)"),
    "Inconspicious": ("不起眼", "未同谋", "卡DB 88032 时运与愚行 Isamara Ordoñez traits 官方=未同谋；engine Inconspicious 即该卡"),
}

def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)

def save(p, d):
    with open(p, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
        f.write("\n")

def main():
    mp = f"{ROOT}/frontend/src/locales/zh-cn/modifiers.json"
    tp = f"{ROOT}/frontend/src/locales/zh-cn/traits.json"
    ap = f"{ROOT}/docs/zh-cn-p2/zh-cn-p2-translations.json"
    mods, traits, archive = load(mp), load(tp), load(ap)

    # P1 snapshot for the 6 pre-existing modifierPanel keys
    p1_panel = {k: mods["modifierPanel"][k] for k in ("count", "countPlural", "more", "none", "open", "source")}

    applied = []
    for k, (old, new, why) in MOD.items():
        cur = mods["modifierTag"][k]
        assert cur == old, f"{k}: expected {old!r}, found {cur!r}"
        mods["modifierTag"][k] = new
        applied.append((f"modifierTag.{k}", old, new, why))
    for k, (old, new, why) in GROUP.items():
        assert mods["modifierGroup"][k] == old
        mods["modifierGroup"][k] = new
        applied.append((f"modifierGroup.{k}", old, new, why))
    for k, (old, new, why) in TRAITS.items():
        assert traits["trait"][k] == old
        traits["trait"][k] = new
        applied.append((f"trait.{k}", old, new, why))

    assert mods["modifierPanel"] == {**p1_panel, "pin": mods["modifierPanel"]["pin"], "unknownSource": mods["modifierPanel"]["unknownSource"]}
    for k, v in p1_panel.items():
        assert mods["modifierPanel"][k] == v

    # archive sync
    amap = {e["key"]: e for e in archive}
    for key, old, new, why in applied:
        e = amap[key]
        assert e["zh"] == old, f"archive {key}: {e['zh']!r} != {old!r}"
        e["zh"] = new
        e["status"] = "reviewed"
        e["note"] = ("独立复核修订：" + why) if not e.get("note") else (e["note"] + "；独立复核修订：" + why)

    save(mp, mods); save(tp, traits); save(ap, archive)
    print(f"applied {len(applied)} revisions")
    for key, old, new, _ in applied:
        print(f"  {key}: {old} -> {new}")

if __name__ == "__main__":
    main()
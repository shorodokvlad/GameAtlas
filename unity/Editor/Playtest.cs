// SPDX-License-Identifier: AGPL-3.0-only
using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace GameAtlas.Editor
{
    [Unity.Scripting.LifecycleManagement.NoAutoStaticsCleanup]
    internal static class Playtest
    {
        const string Menu = "Tools/GameAtlas/Record playtest";
        [Serializable] class Run
        {
            public string session, id = Guid.NewGuid().ToString("N"), started = DateTime.UtcNow.ToString("o");
            public bool active = true;
            public List<Sample> samples = new List<Sample>();
        }
        [Serializable] class Sample
        {
            public string scene;
            public float t, x, y, z, fps, hp, coins, quests;
            public bool healthKnown, coinsKnown, questsKnown;
            public int actor;
        }
        static Run run;
        static int frame;
        static float start, last;
        static GameObject player;
        [MenuItem(Menu, true)]
        static bool Check()
        {
            UnityEditor.Menu.SetChecked(Menu, run != null && run.active);
            return EditorApplication.isPlaying && SessionState.GetBool("GameAtlas.Live", false);
        }
        [MenuItem(Menu)]
        static void Toggle()
        {
            if (run != null && run.active) { run.active = false; changed = true; return; }
            player = GameObject.FindWithTag("Player");
            if (!player) { Debug.LogWarning("GameAtlas needs an active object tagged Player."); return; }
            run = new Run();
            start = last = Time.unscaledTime;
            frame = Time.frameCount;
            changed = true;
        }
        static bool changed;
        internal static void Clear() { run = null; player = null; changed = false; }
        static bool Read(SerializedObject obj, out float value, params string[] names)
        {
            foreach (var name in names)
            {
                var field = obj.FindProperty(name);
                if (field == null) continue;
                if (field.propertyType == SerializedPropertyType.Integer) { value = field.intValue; return true; }
                if (field.propertyType == SerializedPropertyType.Float) { value = field.floatValue; return true; }
            }
            value = 0;
            return false;
        }
        internal static object Poll(string session)
        {
            if (run == null) return null;
            if (run.active && !EditorApplication.isPlaying) { run.active = false; changed = true; }
            if (run.active && !EditorApplication.isPaused && Time.unscaledTime - last >= .5f)
            {
                var now = Time.unscaledTime;
                if (!player || !player.activeInHierarchy) player = GameObject.FindWithTag("Player");
                if (!player) return null;
                var p = player.transform.position;
                var s = new Sample { scene = player.scene.name, actor = player.GetEntityId().GetHashCode(),
                    t = now - start, x = p.x, y = p.y, z = p.z, fps = (Time.frameCount - frame) / (now - last) };
                foreach (var component in player.GetComponents<MonoBehaviour>())
                {
                    if (!component) continue;
                    using (var obj = new SerializedObject(component))
                    {
                        if (!s.healthKnown) s.healthKnown = Read(obj, out s.hp, "currentHealth", "health", "hp");
                        if (!s.coinsKnown) s.coinsKnown = Read(obj, out s.coins, "coins", "gold", "money");
                        if (!s.questsKnown) s.questsKnown = Read(obj, out s.quests, "completedQuests", "questsCompleted");
                    }
                }
                run.samples.Add(s);
                last = now;
                frame = Time.frameCount;
                if (run.samples.Count >= 3600) run.active = false;
                changed = true;
            }
            if (!changed) return null;
            changed = false;
            run.session = session;
            return run;
        }
    }
}

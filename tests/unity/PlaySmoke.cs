using UnityEngine;
using UnityEditor;
using System.IO;
using System.Reflection;
using GameAtlas.Editor;

[Unity.Scripting.LifecycleManagement.NoAutoStaticsCleanup]
public static class PlaySmoke
{
    static AtlasMarker marker;
    static double deadline;
    const string Key = "AtlasSmoke.Play";
    public static void Run()
    {
        if (!File.Exists(".atlas-smoke")) throw new System.Exception("Disposable project required");
        SessionState.SetBool(Key,true);
        Watch();
        EditorApplication.EnterPlaymode();
    }
    [InitializeOnLoadMethod]
    static void Watch()
    {
        if (!SessionState.GetBool(Key,false)) return;
        deadline = EditorApplication.timeSinceStartup + 40;
        EditorApplication.update -= Inspect;
        EditorApplication.update += Inspect;
    }
    static void Inspect()
    {
        if (EditorApplication.timeSinceStartup > deadline) { EditorApplication.Exit(2); return; }
        if (!Application.isPlaying) return;
        if (!marker)
        {
            marker = new GameObject("Runner").AddComponent<AtlasMarker>();
            marker.tag = "Player";
            Bridge.Toggle();
            EditorApplication.ExecuteMenuItem("Tools/GameAtlas/Record playtest");
            return;
        }
        var dir = typeof(Bridge).GetField("directory", BindingFlags.Static | BindingFlags.NonPublic).GetValue(null) as string;
        if (dir == null) return;
        var path = Path.Combine(dir,"playtest.json");
        if (!File.Exists(path)) return;
        var text = File.ReadAllText(path);
        if (!text.Contains("\"hp\":100")) return;
        marker.health = 0;
        marker.coins = 25;
        marker.completedQuests = 1;
        marker.transform.position = Vector3.right * 5;
        if (!text.Contains("\"hp\":0") || !text.Contains("\"coins\":25") || !text.Contains("\"quests\":1") || !text.Contains("\"x\":5")) return;
        SessionState.SetBool(Key,false);
        Bridge.Toggle();
        Debug.Log("ATLAS_PLAY passed player movement and counters");
        EditorApplication.Exit(0);
    }
}
